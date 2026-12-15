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
import {ScanService} from '@client/modules/scan/services/scan/scan.service';
/* Native Dependencies */
import {OrcEcashSubsectionWalletModule} from '@client/modules/ecash/modules/ecash-subsection-wallet/ecash-subsection-wallet.module';
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashMeltQuote} from '@client/modules/ecash/classes/ecash-melt-quote.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
/* Shared Dependencies */
import {OrchardNut5Method, WalletOperationState, WalletOperationType} from '@shared/generated.types';
/* Local Dependencies */
import {EcashSubsectionWalletPayToComponent} from './ecash-subsection-wallet-pay-to.component';

/** BOLT 11 test vectors: ₿ 250,000 for "1 cup coffee", expiring at 1496314718; and one with no amount */
const INVOICE =
	'lnbc2500u1pvjluezsp5zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zygspp5qqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqypqdq5xysxxatsyp3k7enxv4jsxqzpu9qrsgquk0rl77nj30yxdy8j9vdx85fkpmdla2087ne0xh8nhedh8w27kyke0lp53ut353s06fv3qfegext0eh0ymjpf39tuven09sam30g4vgpfna3rh';
const AMOUNTLESS =
	'lnbc1pvjluezsp5zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zygspp5qqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqypqdpl2pkx2ctnv5sxxmmwwd5kgetjypeh2ursdae8g6twvus8g6rfwvs8qun0dfjkxaq9qrsgq357wnc5r2ueh7ck6q93dj32dlqnls087fxdwk8qakdyafkq3yap9us6v52vjjsrvywa6rt52cm9r9zqt8r2t7mlcwspyetp5h2tztugp9lfyql';
/** A BOLT 12 offer leaving the amount to the payer */
const OFFER = 'lno1zcss9mk8y3wkklfvevcrszlmu23kfrxh49px20665dqwmn4p72pksese';
/** A BIP 173 address, and a BIP 21 link asking it for ₿ 10,000 */
const ADDRESS = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4';
const LINK = `bitcoin:${ADDRESS}?amount=0.0001`;

describe('EcashSubsectionWalletPayToComponent', () => {
	let component: EcashSubsectionWalletPayToComponent;
	let fixture: ComponentFixture<EcashSubsectionWalletPayToComponent>;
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
	const holdTwoUnits = (method = 'bolt11'): void => {
		const maple = mint('maple', [
			{method, unit: 'sat'},
			{method, unit: 'usd'},
		]);
		fixture.componentRef.setInput('kinds', ['bolt11', 'bolt12', 'onchain']);
		fixture.componentRef.setInput('start', {mint: maple, unit: 'sat'});
		fixture.componentRef.setInput('mints', [maple]);
		fixture.componentRef.setInput('balances', [
			new EcashBalance({mint_id: 'maple', unit: 'sat', balance: 300000}),
			new EcashBalance({mint_id: 'maple', unit: 'usd', balance: 300}),
		]);
		fixture.detectChanges();
	};
	const typeAmount = (amount: number): void => {
		component.form.controls.amount.setValue(amount);
		fixture.detectChanges();
	};
	const max = (): HTMLButtonElement | null => fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-max-button button');
	const amount_entry = (): HTMLElement | null => fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-amount');

	const configure = async (sheet: boolean) => {
		Settings.now = () => 1496314700_000;
		quoted = new Subject<EcashMeltQuote>();
		ecash_service = {
			newMeltQuote: jasmine.createSpy('newMeltQuote').and.returnValue(quoted),
			payMeltQuote: jasmine.createSpy('payMeltQuote'),
			watchOperation: jasmine.createSpy('watchOperation').and.returnValue(NEVER),
		};
		await TestBed.configureTestingModule({
			imports: [OrcEcashSubsectionWalletModule],
			providers: [
				{provide: EcashService, useValue: ecash_service},
				{provide: FormPanelRef, useValue: {close: jasmine.createSpy('close'), setResult: jasmine.createSpy('setResult')}},
				{provide: FormPanelMotionService, useValue: {go: (_nav: string, change: () => void) => change()}},
				{provide: ScanService, useValue: {available: () => Promise.resolve(true), open: () => new Promise(() => undefined)}},
				...(sheet ? [{provide: MatBottomSheetRef, useValue: {}}] : []),
			],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashSubsectionWalletPayToComponent);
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

	it('says under the field why a paste can’t be paid: not a payment, no amount the mint takes, or expired', () => {
		paste('hello');
		expect(shown_error()).toBe('Not an invoice, offer or address');

		paste(AMOUNTLESS);
		expect(shown_error()).toBe("This mint can't pay invoices without an amount");
		expect(amount_entry()).toBeNull();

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
		expect(ecash_service.newMeltQuote).toHaveBeenCalledOnceWith({
			mint_id: 'cedar',
			method: 'bolt11',
			unit: 'sat',
			request: INVOICE,
			amount_msat: null,
		});
		expect(text()).toContain('Getting a quote…');

		quoted.next(quote);
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-pay-review')).not.toBeNull();
		expect(fixture.nativeElement.querySelector('orc-form-panel-layout').inert).toBeTrue();

		component.onReviewBack();
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-pay-review')).toBeNull();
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

	it('takes an amount for an invoice without one at a mint that says it pays them', () => {
		const ash = mint('ash', [{method: 'bolt11', unit: 'sat', options: {amountless: true}}]);
		fixture.componentRef.setInput('start', {mint: ash, unit: 'sat'});
		paste(AMOUNTLESS);
		expect(shown_error()).toBeNull();
		expect(amount_entry()).not.toBeNull();
	});

	it('asks for the amount an offer leaves open, quoting the msat typed, with Max on the mint', () => {
		holdTwoUnits('bolt12');
		paste(OFFER);
		expect(component.detected()).toBe('bolt12');
		expect(amount_entry()).not.toBeNull();
		expect(
			fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-mint-chip orc-ecash-subsection-wallet-max-button'),
		).not.toBeNull();
		expect(submit().disabled).toBeTrue();

		typeAmount(2100);
		submit().click();
		expect(ecash_service.newMeltQuote).toHaveBeenCalledOnceWith({
			mint_id: 'maple',
			method: 'bolt12',
			unit: 'sat',
			request: OFFER,
			amount_msat: 2_100_000,
		});
	});

	it('takes the amount in sats when paying from a unit that isn’t bitcoin, keeping what was typed', () => {
		holdTwoUnits('bolt12');
		paste(OFFER);
		typeAmount(1000);
		component.onUnit('usd');
		expect(component.entry_unit()).toBe('sat');
		expect(component.limits()).toEqual({min: null, max: null});

		component.onReview();
		expect(ecash_service.newMeltQuote).toHaveBeenCalledOnceWith({
			mint_id: 'maple',
			method: 'bolt12',
			unit: 'usd',
			request: OFFER,
			amount_msat: 1_000_000,
		});
	});

	it('fills in the most it can pay with Max, holding the unit still meanwhile, and reviews that quote without asking again', () => {
		holdTwoUnits('bolt12');
		paste(OFFER);
		max()!.click();
		component.onUnit('usd');
		expect(component.unit()).toBe('sat');
		expect(ecash_service.newMeltQuote).toHaveBeenCalledOnceWith({
			mint_id: 'maple',
			method: 'bolt12',
			unit: 'sat',
			request: OFFER,
			max: true,
		});

		const most = new EcashMeltQuote({...quote, quote_id: 'melt-max', amount: 299_000, amount_msat: 299_000_000, expiry: 1496314710});
		quoted.next(most);
		fixture.detectChanges();
		expect(component.form.controls.amount.value).toBe(299_000);

		component.onReview();
		expect(ecash_service.newMeltQuote).toHaveBeenCalledTimes(1);
		expect(component.review()?.quote).toBe(most);
	});

	it('asks for an address’s amount in the unit paying, and in dollars from USD', () => {
		holdTwoUnits('onchain');
		paste(ADDRESS);
		expect(component.detected()).toBe('onchain');
		expect(component.entry_unit()).toBe('sat');
		typeAmount(10_000);
		component.onReview();
		expect(ecash_service.newMeltQuote).toHaveBeenCalledOnceWith({
			mint_id: 'maple',
			method: 'onchain',
			unit: 'sat',
			request: ADDRESS,
			amount: 10_000,
		});
		quoted.next(new EcashMeltQuote({...quote, amount: 10_000, amount_msat: null}));

		component.onReviewBack();
		component.onUnit('usd');
		expect(component.entry_unit()).toBe('usd');
		expect(component.form.controls.amount.value).toBeNull();
		typeAmount(11);
		component.onReview();
		expect(ecash_service.newMeltQuote).toHaveBeenCalledWith(jasmine.objectContaining({unit: 'usd', amount: 1100}));
	});

	it('takes a link’s amount from a bitcoin unit, and has dollars typed from USD', () => {
		holdTwoUnits('onchain');
		paste(LINK);
		expect(amount_entry()).toBeNull();
		expect(text()).toContain('10,000');
		component.onReview();
		expect(ecash_service.newMeltQuote).toHaveBeenCalledOnceWith(jasmine.objectContaining({request: ADDRESS, amount: 10_000}));
		quoted.next(new EcashMeltQuote({...quote, amount: 10_000, amount_msat: null}));

		component.onReviewBack();
		component.onUnit('usd');
		fixture.detectChanges();
		expect(amount_entry()).not.toBeNull();
	});

	it('says what was pasted isn’t the method picked', () => {
		holdTwoUnits('onchain');
		fixture.componentRef.setInput('method', 'onchain');
		fixture.componentRef.setInput('kinds', ['onchain']);
		paste(INVOICE);
		expect(shown_error()).toBe('Not a Bitcoin address');
	});

	it('clears a typed amount when what was pasted changes, and reviews a kept quote with the reading just pasted', () => {
		holdTwoUnits('onchain');
		paste(ADDRESS);
		typeAmount(10_000);
		component.onReview();
		quoted.next(new EcashMeltQuote({...quote, amount: 10_000, amount_msat: null, expiry: 1496314710}));
		component.onReviewBack();

		paste(`${LINK}&message=Lunch`);
		expect(component.form.controls.amount.value).toBeNull();
		component.onReview();
		expect(ecash_service.newMeltQuote).toHaveBeenCalledTimes(1);
		expect(component.review()?.option.description).toBe('Lunch');
	});

	it('fills an address’s amount from Max in the unit', () => {
		holdTwoUnits('onchain');
		paste(ADDRESS);
		max()!.click();
		quoted.next(new EcashMeltQuote({...quote, quote_id: 'melt-max', amount: 296_000, amount_msat: null, expiry: 1496314710}));
		expect(component.form.controls.amount.value).toBe(296_000);
		component.onReview();
		expect(ecash_service.newMeltQuote).toHaveBeenCalledTimes(1);
	});

	it('offers the units the mint pays out in as chips in a side panel, once the wallet holds more than one', () => {
		holdTwoUnits();
		expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-unit-picker')).toBeNull();

		fixture.nativeElement.querySelector('orc-cashu-unit-chips .cashu-unit-chip:not(.orc-pill-selected)').click();
		expect(component.unit()).toBe('usd');
	});

	describe('in a bottom sheet', () => {
		beforeAll(() => (in_sheet = true));
		afterAll(() => (in_sheet = false));

		it('scans a code into the field one level deeper, then reads it as if pasted', async () => {
			await fixture.whenStable();
			fixture.detectChanges();
			const scan: HTMLButtonElement = fixture.nativeElement.querySelector('button[aria-label="Scan QR code"]');
			scan.click();
			fixture.detectChanges();
			expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-scan')?.textContent).toContain(
				'Point the camera at an invoice, offer or address',
			);
			expect(fixture.nativeElement.querySelector('orc-form-panel-layout').inert).toBeTrue();

			component.onScanned(INVOICE);
			fixture.detectChanges();
			expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-scan')).toBeNull();
			expect(component.form.controls.request.value).toBe(INVOICE);
			expect(component.pick()?.option?.kind).toBe('bolt11');
			expect(document.activeElement).toBe(scan);
		});

		it('keeps the method and mint on one row while the mint pays in one unit', () => {
			expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-unit-picker')).toBeNull();
			expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-mint-chip').classList).toContain('flex-1');
		});

		it('puts the unit pill beside the method, moving the mint to a row of its own', () => {
			holdTwoUnits();
			expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-unit-picker')).not.toBeNull();
			expect(fixture.nativeElement.querySelector('orc-cashu-unit-chips')).toBeNull();
			const chip: HTMLElement = fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-mint-chip');
			expect(chip.classList).toContain('w-full');
			expect(chip.classList).not.toContain('flex-1');
		});

		it('enters an amount with the keypad, Max under it rather than on the mint', () => {
			holdTwoUnits('bolt12');
			paste(OFFER);
			expect(
				fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-mint-chip orc-ecash-subsection-wallet-max-button'),
			).toBeNull();
			expect(max()).not.toBeNull();
			expect(fixture.nativeElement.querySelector('orc-form-keypad')).not.toBeNull();
		});

		it('keeps what was pasted to one line while an amount is entered under it', () => {
			const field_max = (): number => parseFloat(fixture.nativeElement.querySelector('textarea').style.maxHeight);
			paste(INVOICE);
			const tall = field_max();

			holdTwoUnits('bolt12');
			paste(OFFER);
			expect(field_max()).toBeLessThan(tall);
		});
	});
});
