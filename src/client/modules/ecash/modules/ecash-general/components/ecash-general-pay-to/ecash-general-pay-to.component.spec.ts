/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Vendor Dependencies */
import {MatBottomSheetRef} from '@angular/material/bottom-sheet';
import {Settings} from 'luxon';
import {NEVER, Subject, throwError} from 'rxjs';
/* Application Dependencies */
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
/* Native Dependencies */
import {OrcEcashGeneralModule} from '@client/modules/ecash/modules/ecash-general/ecash-general.module';
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashMeltQuote} from '@client/modules/ecash/classes/ecash-melt-quote.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
/* Shared Dependencies */
import {OrchardNut5Method, WalletOperationState, WalletOperationType} from '@shared/generated.types';
/* Local Dependencies */
import {EcashGeneralPayToComponent} from './ecash-general-pay-to.component';

/** BOLT 11 test vectors: ₿ 250,000 for "1 cup coffee", expiring at 1496314718; and one with no amount */
const INVOICE =
	'lnbc2500u1pvjluezsp5zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zygspp5qqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqypqdq5xysxxatsyp3k7enxv4jsxqzpu9qrsgquk0rl77nj30yxdy8j9vdx85fkpmdla2087ne0xh8nhedh8w27kyke0lp53ut353s06fv3qfegext0eh0ymjpf39tuven09sam30g4vgpfna3rh';
const AMOUNTLESS =
	'lnbc1pvjluezsp5zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zygspp5qqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqypqdpl2pkx2ctnv5sxxmmwwd5kgetjypeh2ursdae8g6twvus8g6rfwvs8qun0dfjkxaq9qrsgq357wnc5r2ueh7ck6q93dj32dlqnls087fxdwk8qakdyafkq3yap9us6v52vjjsrvywa6rt52cm9r9zqt8r2t7mlcwspyetp5h2tztugp9lfyql';

describe('EcashGeneralPayToComponent', () => {
	let component: EcashGeneralPayToComponent;
	let fixture: ComponentFixture<EcashGeneralPayToComponent>;
	let ecash_service: {newMeltQuote: jasmine.Spy; payMeltQuote: jasmine.Spy; watchOperation: jasmine.Spy};
	let quoted: Subject<EcashMeltQuote>;

	const mint = (id: string, melts: OrchardNut5Method[]): EcashMint =>
		new EcashMint({
			id,
			urls: [],
			is_orchard: false,
			created_at: 0,
			info: {name: 'Cedar Mint', nuts: {nut4: {disabled: false, methods: []}, nut5: {disabled: false, methods: melts}}},
		});
	const cedar = mint('cedar', [{method: 'bolt11', unit: 'sat'}]);
	const quote = new EcashMeltQuote({
		quote_id: 'melt-1',
		amount: 250000,
		expiry: null,
		balance: 300000,
		fees: [{fee: 500, total: 250500, sufficient: true}],
	});
	const text = (): string => fixture.nativeElement.textContent.replace(/\s+/g, ' ');
	const submit = (): HTMLButtonElement => fixture.nativeElement.querySelector('.ecash-pay-to-submit');
	const shown_error = (): string | null => fixture.nativeElement.querySelector('mat-error')?.textContent.trim() ?? null;
	const paste = (value: string): void => {
		component.form.controls.request.setValue(value);
		fixture.detectChanges();
	};
	/** Pays from a mint holding sat and usd, both of which it pays out in */
	const holdTwoUnits = (): void => {
		const maple = mint('maple', [
			{method: 'bolt11', unit: 'sat'},
			{method: 'bolt11', unit: 'usd'},
		]);
		fixture.componentRef.setInput('start', {mint: maple, unit: 'sat'});
		fixture.componentRef.setInput('mints', [maple]);
		fixture.componentRef.setInput('balances', [
			new EcashBalance({mint_id: 'maple', unit: 'sat', balance: 300000}),
			new EcashBalance({mint_id: 'maple', unit: 'usd', balance: 300}),
		]);
		fixture.detectChanges();
	};

	const configure = async (sheet: boolean) => {
		Settings.now = () => 1496314700_000;
		quoted = new Subject<EcashMeltQuote>();
		ecash_service = {
			newMeltQuote: jasmine.createSpy('newMeltQuote').and.returnValue(quoted),
			payMeltQuote: jasmine.createSpy('payMeltQuote'),
			watchOperation: jasmine.createSpy('watchOperation').and.returnValue(NEVER),
		};
		await TestBed.configureTestingModule({
			imports: [OrcEcashGeneralModule],
			providers: [
				{provide: EcashService, useValue: ecash_service},
				{provide: FormPanelRef, useValue: {close: jasmine.createSpy('close'), setResult: jasmine.createSpy('setResult')}},
				{provide: FormPanelMotionService, useValue: {go: (_nav: string, change: () => void) => change()}},
				...(sheet ? [{provide: MatBottomSheetRef, useValue: {}}] : []),
			],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashGeneralPayToComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('method', 'auto');
		fixture.componentRef.setInput('kinds', ['bolt11']);
		fixture.componentRef.setInput('start', {mint: cedar, unit: 'sat'});
		fixture.componentRef.setInput('mints', [cedar]);
		fixture.componentRef.setInput('balances', [new EcashBalance({mint_id: 'cedar', unit: 'sat', balance: 300000})]);
		fixture.detectChanges();
	};

	let in_sheet = false;

	beforeEach(() => configure(in_sheet));

	afterEach(() => {
		Settings.now = () => Date.now();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('reads a pasted invoice as a detected BOLT 11 payment, with its amount and description, ready to review', () => {
		expect(text()).toContain('Pay to');
		expect(submit().disabled).toBeTrue();

		paste(INVOICE);
		expect(component.detected()).toBe('bolt11');
		expect(text()).toContain('Lightning invoice');
		expect(text()).toContain('Detected');
		expect(text()).toContain('250,000');
		expect(text()).toContain('1 cup coffee');
		expect(submit().disabled).toBeFalse();
	});

	it('says under the field why a paste can’t be paid: not a payment, no amount, or expired', () => {
		paste('hello');
		expect(shown_error()).toBe('Not an invoice, offer or address');

		paste(AMOUNTLESS);
		expect(shown_error()).toBe('This invoice has no amount');

		Settings.now = () => 1496314800_000;
		paste(` ${INVOICE}`);
		expect(shown_error()).toBe('This invoice expired');
		expect(submit().disabled).toBeTrue();

		paste('');
		expect(shown_error()).toBeNull();
	});

	it('points a pasted token to Receive', () => {
		const receive = jasmine.createSpy('receive');
		component.receive.subscribe(receive);
		paste('cashuBexampletoken');
		expect(text()).toContain("That's an ecash token.");
		submit().click();
		expect(receive).toHaveBeenCalledOnceWith('cashuBexampletoken');
	});

	it('asks the mint for a quote and reviews it one level deeper, coming back to what was pasted', () => {
		paste(INVOICE);
		submit().click();
		fixture.detectChanges();
		expect(ecash_service.newMeltQuote).toHaveBeenCalledOnceWith({mint_id: 'cedar', method: 'bolt11', unit: 'sat', request: INVOICE});
		expect(text()).toContain('Getting a quote…');

		quoted.next(quote);
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('orc-ecash-general-pay-review')).not.toBeNull();
		expect(fixture.nativeElement.querySelector('orc-form-panel-layout').inert).toBeTrue();

		component.onReviewBack();
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('orc-ecash-general-pay-review')).toBeNull();
		expect(component.form.controls.request.value).toBe(INVOICE);
	});

	it('offers the same quote again on coming back while the mint keeps it open, and asks again once it expires', () => {
		const open = new EcashMeltQuote({...quote, expiry: 1496314710});
		paste(INVOICE);
		component.onReview();
		quoted.next(open);
		component.onReviewBack();
		component.onReview();
		expect(ecash_service.newMeltQuote).toHaveBeenCalledTimes(1);
		expect(component.review()?.quote).toBe(open);

		component.onReviewBack();
		Settings.now = () => 1496314712_000;
		component.onReview();
		expect(ecash_service.newMeltQuote).toHaveBeenCalledTimes(2);
	});

	it('keeps a refusal on the form in the mint’s own words, until the paste changes', () => {
		const details = 'Amount below the minimum';
		ecash_service.newMeltQuote.and.returnValue(
			throwError(() => new OrchardErrors([{message: 'EcashWalletError', extensions: {code: 70001, details}}])),
		);
		paste(INVOICE);
		component.onReview();
		fixture.detectChanges();
		expect(shown_error()).toContain(details);
		expect(component.quoting()).toBeFalse();

		paste(` ${INVOICE}`);
		expect(shown_error()).toBeNull();
	});

	it('forgets the quote once a payment starts on it, asking the mint again next time', () => {
		const moved = jasmine.createSpy('moved');
		component.moved.subscribe(moved);
		const open = new EcashMeltQuote({...quote, expiry: 1496314710});
		paste(INVOICE);
		component.onReview();
		quoted.next(open);
		const paying = new EcashOperation({
			id: 'op-1',
			mint_id: 'cedar',
			type: WalletOperationType.Melt,
			state: WalletOperationState.Executing,
			unit: 'sat',
			amount: 250000,
			created_at: 0,
			updated_at: 0,
		});
		component.onMoved(paying);
		expect(moved).toHaveBeenCalledOnceWith(paying);

		component.onReviewBack();
		component.onReview();
		expect(ecash_service.newMeltQuote).toHaveBeenCalledTimes(2);
	});

	it('offers the units the mint pays out in as chips in a side panel, once the wallet holds more than one', () => {
		holdTwoUnits();
		expect(fixture.nativeElement.querySelector('orc-ecash-general-unit-picker')).toBeNull();

		fixture.nativeElement.querySelector('orc-cashu-unit-chips .cashu-unit-chip:not(.orc-pill-selected)').click();
		expect(component.unit()).toBe('usd');
	});

	describe('in a bottom sheet', () => {
		beforeAll(() => (in_sheet = true));
		afterAll(() => (in_sheet = false));

		it('keeps the method and mint on one row while the mint pays in one unit', () => {
			expect(fixture.nativeElement.querySelector('orc-ecash-general-unit-picker')).toBeNull();
			expect(fixture.nativeElement.querySelector('orc-ecash-general-mint-chip').classList).toContain('flex-1');
		});

		it('puts the unit pill beside the method, moving the mint to a row of its own', () => {
			holdTwoUnits();
			expect(fixture.nativeElement.querySelector('orc-ecash-general-unit-picker')).not.toBeNull();
			expect(fixture.nativeElement.querySelector('orc-cashu-unit-chips')).toBeNull();
			const chip: HTMLElement = fixture.nativeElement.querySelector('orc-ecash-general-mint-chip');
			expect(chip.classList).toContain('w-full');
			expect(chip.classList).not.toContain('flex-1');
		});
	});
});
