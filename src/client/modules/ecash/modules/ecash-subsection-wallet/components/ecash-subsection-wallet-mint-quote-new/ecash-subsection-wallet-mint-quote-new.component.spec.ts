/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Vendor Dependencies */
import {Subject, throwError} from 'rxjs';
/* Application Dependencies */
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
/* Native Dependencies */
import {OrcEcashSubsectionWalletModule} from '@client/modules/ecash/modules/ecash-subsection-wallet/ecash-subsection-wallet.module';
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashMintQuote} from '@client/modules/ecash/classes/ecash-mint-quote.class';
/* Shared Dependencies */
import {OrchardNut4Method} from '@shared/generated.types';
/* Local Dependencies */
import {EcashSubsectionWalletMintQuoteNewComponent} from './ecash-subsection-wallet-mint-quote-new.component';

describe('EcashSubsectionWalletMintQuoteNewComponent', () => {
	let component: EcashSubsectionWalletMintQuoteNewComponent;
	let fixture: ComponentFixture<EcashSubsectionWalletMintQuoteNewComponent>;
	let ecash_service: {newMintQuote: jasmine.Spy};
	let made: Subject<EcashMintQuote>;

	const mint = (id: string, name: string, methods: OrchardNut4Method[]): EcashMint =>
		new EcashMint({
			id,
			urls: [],
			is_orchard: false,
			created_at: 0,
			info: {name, nuts: {nut4: {disabled: false, methods}, nut5: {disabled: false, methods: []}}},
		});
	const cedar = mint('cedar', 'Cedar Mint', [
		{method: 'bolt11', unit: 'sat', min_amount: 1, max_amount: 500000, options: {description: true}},
		{method: 'bolt11', unit: 'usd'},
	]);
	const fern = mint('fern', 'Fern Mint', [{method: 'bolt11', unit: 'sat'}]);
	const quote = new EcashMintQuote({
		id: 'quote-1',
		mint_id: 'cedar',
		method: 'bolt11',
		unit: 'sat',
		request: 'lnbc50u1fake',
		amount: 5000,
		amount_paid: 0,
		received: 0,
		payments: 0,
		final: false,
		latest: false,
		deposits: [],
		created_at: 0,
		updated_at: 0,
	});
	const text = (): string => fixture.nativeElement.textContent.replace(/\s+/g, ' ');
	const submit = (): HTMLButtonElement => fixture.nativeElement.querySelector('.ecash-mint-quote-new-submit');

	/** Types an amount as an edit */
	const enter = (amount: number): void => {
		component.form.controls.amount.markAsDirty();
		component.form.controls.amount.setValue(amount);
		fixture.detectChanges();
	};

	beforeEach(async () => {
		made = new Subject<EcashMintQuote>();
		ecash_service = {newMintQuote: jasmine.createSpy('newMintQuote').and.returnValue(made)};
		await TestBed.configureTestingModule({
			imports: [OrcEcashSubsectionWalletModule],
			providers: [
				{provide: EcashService, useValue: ecash_service},
				{provide: FormPanelRef, useValue: {close: jasmine.createSpy('close'), setResult: jasmine.createSpy('setResult')}},
				{provide: FormPanelMotionService, useValue: {go: (_nav: string, change: () => void) => change()}},
			],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashSubsectionWalletMintQuoteNewComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('method', 'bolt11');
		fixture.componentRef.setInput('target', {mint: cedar, unit: 'sat'});
		fixture.componentRef.setInput('mints', [cedar, fern]);
		fixture.componentRef.setInput('balances', [new EcashBalance({mint_id: 'cedar', unit: 'sat', balance: 900})]);
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('opens on the target mint, with a description field only where the mint takes one, and the units it takes', () => {
		expect(text()).toContain('Cedar Mint');
		expect(fixture.nativeElement.querySelector('.ecash-amount-note').textContent.trim()).toBe('');
		expect(text()).toContain('Description (optional)');
		expect(component.chips()).toEqual([
			{unit: 'sat', amount: 900},
			{unit: 'usd', amount: 0},
		]);

		component.onPickMint(fern);
		fixture.detectChanges();
		expect(text()).toContain('Fern Mint');
		expect(text()).not.toContain('Description (optional)');
	});

	it('names the mint’s limits only once the amount breaks one', () => {
		enter(600000);
		expect(text()).toContain('Cannot be greater than ₿ 500,000');
		expect(submit().disabled).toBeTrue();
	});

	it('asks the mint for an invoice for the amount and description, locked meanwhile, and hands it on', () => {
		const quoted = jasmine.createSpy('quoted');
		component.quoted.subscribe(quoted);
		enter(5000);
		component.form.controls.description.setValue('  Coffee  ');
		submit().click();
		fixture.detectChanges();
		expect(ecash_service.newMintQuote).toHaveBeenCalledOnceWith({
			mint_id: 'cedar',
			method: 'bolt11',
			unit: 'sat',
			amount: 5000,
			description: 'Coffee',
		});
		expect(text()).toContain('Creating invoice…');
		expect(submit().disabled).toBeTrue();

		made.next(quote);
		fixture.detectChanges();
		expect(quoted).toHaveBeenCalledOnceWith(quote);
		expect(component.creating()).toBeFalse();
	});

	it('leaves the description out where the mint takes none', () => {
		component.onPickMint(fern);
		enter(21);
		component.form.controls.description.setValue('Coffee');
		component.onCreate();
		expect(ecash_service.newMintQuote).toHaveBeenCalledOnceWith(jasmine.objectContaining({mint_id: 'fern', description: null}));
	});

	it('says why the mint refused, in its own words, until the amount changes', () => {
		const details = 'Amount out of range';
		ecash_service.newMintQuote.and.returnValue(
			throwError(() => new OrchardErrors([{message: 'EcashWalletError', extensions: {code: 70001, details}}])),
		);
		enter(5000);
		component.onCreate();
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(details);
		expect(submit().disabled).toBeFalse();

		enter(4000);
		expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
	});

	it('clears the amount when the unit changes, as its precision may differ', () => {
		enter(5000);
		component.onUnit('usd');
		expect(component.form.controls.amount.value).toBeNull();
		expect(component.unit()).toBe('usd');
	});
});
