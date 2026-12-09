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
import {EcashMintQuote} from '@client/modules/ecash/classes/ecash-mint-quote.class';
/* Shared Dependencies */
import {OrchardNut4Method} from '@shared/generated.types';
/* Local Dependencies */
import {EcashSubsectionWalletOfferNewComponent} from './ecash-subsection-wallet-offer-new.component';

describe('EcashSubsectionWalletOfferNewComponent', () => {
	let component: EcashSubsectionWalletOfferNewComponent;
	let fixture: ComponentFixture<EcashSubsectionWalletOfferNewComponent>;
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
		{method: 'bolt12', unit: 'sat', min_amount: 1, max_amount: 500000, options: {description: true}},
	]);
	const fern = mint('fern', 'Fern Mint', [{method: 'bolt12', unit: 'sat'}]);
	const quote = new EcashMintQuote({
		id: 'offer-2',
		mint_id: 'cedar',
		method: 'bolt12',
		unit: 'sat',
		request: 'lno1fake',
		amount_paid: 0,
		received: 0,
		payments: 0,
		final: false,
		latest: true,
		deposits: [],
		created_at: 0,
		updated_at: 0,
	});
	const text = (): string => fixture.nativeElement.textContent.replace(/\s+/g, ' ');
	const submit = (): HTMLButtonElement => fixture.nativeElement.querySelector('.ecash-offer-new-submit');
	const options = (): HTMLButtonElement[] => Array.from(fixture.nativeElement.querySelectorAll('[role="radio"]'));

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

		fixture = TestBed.createComponent(EcashSubsectionWalletOfferNewComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('method', 'bolt12');
		fixture.componentRef.setInput('mint', cedar);
		fixture.componentRef.setInput('unit', 'sat');
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('makes an offer for any amount by default, with its description, locked meanwhile, and hands it on', () => {
		const created = jasmine.createSpy('created');
		component.created.subscribe(created);
		expect(fixture.nativeElement.querySelector('.orc-form-panel-title').textContent.trim()).toBe('New offer');
		expect(options()[0].getAttribute('aria-checked')).toBe('true');
		expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-amount')).toBeNull();

		component.form.controls.description.setValue('  Tips  ');
		submit().click();
		fixture.detectChanges();
		expect(ecash_service.newMintQuote).toHaveBeenCalledOnceWith({
			mint_id: 'cedar',
			method: 'bolt12',
			unit: 'sat',
			amount: null,
			description: 'Tips',
		});
		expect(text()).toContain('Creating offer…');
		expect(submit().disabled).toBeTrue();

		made.next(quote);
		expect(created).toHaveBeenCalledOnceWith(quote);
	});

	it('asks for a fixed amount within the mint’s limits once Fixed amount is picked', () => {
		options()[1].click();
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-amount')).not.toBeNull();
		expect(submit().disabled).toBeTrue();

		enter(600000);
		expect(text()).toContain('Cannot be greater than ₿ 500,000');
		expect(submit().disabled).toBeTrue();

		enter(2100);
		submit().click();
		expect(ecash_service.newMintQuote).toHaveBeenCalledOnceWith(jasmine.objectContaining({amount: 2100}));
	});

	it('leaves the description out where the mint takes none', () => {
		fixture.componentRef.setInput('mint', fern);
		fixture.detectChanges();
		expect(text()).not.toContain('Description (optional)');
		component.form.controls.description.setValue('Tips');
		component.onCreate();
		expect(ecash_service.newMintQuote).toHaveBeenCalledOnceWith(jasmine.objectContaining({mint_id: 'fern', description: null}));
	});

	it('says why the mint refused, in its own words, until the amount changes', () => {
		const details = 'Amount out of range';
		ecash_service.newMintQuote.and.returnValue(
			throwError(() => new OrchardErrors([{message: 'EcashWalletError', extensions: {code: 70001, details}}])),
		);
		component.onFixed(true);
		enter(2100);
		component.onCreate();
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(details);
		expect(submit().disabled).toBeFalse();

		enter(2000);
		expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
	});

	it('goes back to the offer', () => {
		const back = jasmine.createSpy('back');
		component.back.subscribe(back);
		fixture.nativeElement.querySelector('button[aria-label="Back"]').click();
		expect(back).toHaveBeenCalled();
	});
});
