/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Vendor Dependencies */
import {NEVER, Subject} from 'rxjs';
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
import {OrchardEcashMintQuote, OrchardNut4Method} from '@shared/generated.types';
/* Local Dependencies */
import {EcashSubsectionWalletMintQuoteLatestComponent} from './ecash-subsection-wallet-mint-quote-latest.component';

describe('EcashSubsectionWalletMintQuoteLatestComponent', () => {
	let component: EcashSubsectionWalletMintQuoteLatestComponent;
	let fixture: ComponentFixture<EcashSubsectionWalletMintQuoteLatestComponent>;
	let ecash_service: {openMintQuote: jasmine.Spy; watchMintQuote: jasmine.Spy};
	let opened: Subject<EcashMintQuote>;

	const mint = (id: string, name: string, methods: OrchardNut4Method[]): EcashMint =>
		new EcashMint({
			id,
			urls: [],
			is_orchard: false,
			created_at: 0,
			info: {name, nuts: {nut4: {disabled: false, methods}, nut5: {disabled: false, methods: []}}},
		});
	const cedar = mint('cedar', 'Cedar Mint', [
		{method: 'bolt12', unit: 'sat'},
		{method: 'bolt12', unit: 'usd'},
	]);
	const fern = mint('fern', 'Fern Mint', [{method: 'bolt12', unit: 'sat'}]);
	const offer = (changes: Partial<OrchardEcashMintQuote> = {}): EcashMintQuote =>
		new EcashMintQuote({
			id: 'offer-1',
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
			...changes,
		});
	const text = (): string => fixture.nativeElement.textContent.replace(/\s+/g, ' ');
	const screen = (selector: string): HTMLElement | null => fixture.nativeElement.querySelector(selector);

	beforeEach(async () => {
		ecash_service = {
			openMintQuote: jasmine.createSpy('openMintQuote').and.callFake(() => (opened = new Subject<EcashMintQuote>())),
			watchMintQuote: jasmine.createSpy('watchMintQuote').and.returnValue(NEVER),
		};
		await TestBed.configureTestingModule({
			imports: [OrcEcashSubsectionWalletModule],
			providers: [
				{provide: EcashService, useValue: ecash_service},
				{provide: FormPanelRef, useValue: {close: jasmine.createSpy('close'), setResult: jasmine.createSpy('setResult')}},
				{provide: FormPanelMotionService, useValue: {go: (_nav: string, change: () => void) => change()}},
			],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashSubsectionWalletMintQuoteLatestComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('method', 'bolt12');
		fixture.componentRef.setInput('target', {mint: cedar, unit: 'sat'});
		fixture.componentRef.setInput('mints', [cedar, fern]);
		fixture.componentRef.setInput('balances', [new EcashBalance({mint_id: 'cedar', unit: 'sat', balance: 900})]);
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('opens the mint’s latest offer, waiting meanwhile, and hands it to the page to follow', () => {
		const quoted = jasmine.createSpy('quoted');
		component.quoted.subscribe(quoted);
		expect(ecash_service.openMintQuote).toHaveBeenCalledOnceWith({mint_id: 'cedar', method: 'bolt12', unit: 'sat'});
		expect(screen('mat-spinner')).not.toBeNull();
		expect(screen('orc-ecash-subsection-wallet-mint-quote')).toBeNull();

		const latest = offer();
		opened.next(latest);
		fixture.detectChanges();
		expect(screen('orc-ecash-subsection-wallet-mint-quote')).not.toBeNull();
		expect(text()).toContain('Cedar Mint');
		expect(text()).toContain('Any amount');
		expect(quoted).toHaveBeenCalledOnceWith(latest);
	});

	it('offers the units the mint takes the method in as chips in a side panel, opening the latest offer in the one picked', () => {
		expect(component.chips().map((chip) => chip.unit)).toEqual(['sat', 'usd']);
		expect(screen('orc-ecash-subsection-wallet-unit-picker')).toBeNull();

		screen('orc-cashu-unit-chips .cashu-unit-chip:not(.orc-pill-selected)')!.click();
		fixture.detectChanges();
		expect(ecash_service.openMintQuote).toHaveBeenCalledWith({mint_id: 'cedar', method: 'bolt12', unit: 'usd'});
	});

	it('opens nothing new when the mint picked is the one shown', () => {
		component.onPickMint(mint('cedar', 'Cedar Mint', [{method: 'bolt12', unit: 'sat'}]));
		fixture.detectChanges();
		expect(ecash_service.openMintQuote).toHaveBeenCalledTimes(1);
	});

	it('opens the latest offer of the mint picked, with no unit chips where it takes the method in one unit', () => {
		component.onPickMint(fern);
		fixture.detectChanges();
		expect(ecash_service.openMintQuote).toHaveBeenCalledWith({mint_id: 'fern', method: 'bolt12', unit: 'sat'});
		expect(screen('orc-cashu-unit-chips')).toBeNull();
	});

	it('says why the offer couldn’t be opened, in the mint’s own words, and tries again', () => {
		const details = 'BOLT 12 is not enabled';
		opened.error(new OrchardErrors([{message: 'EcashWalletError', extensions: {code: 70001, details}}]));
		fixture.detectChanges();
		expect(screen('[role="alert"]')!.textContent).toContain(details);

		(screen('.ecash-mint-quote-latest-submit') as HTMLButtonElement).click();
		fixture.detectChanges();
		expect(ecash_service.openMintQuote).toHaveBeenCalledTimes(2);
		expect(screen('[role="alert"]')).toBeNull();
	});

	it('opens the form for a new offer one level deeper, then shows what it makes in place of the old', () => {
		const quoted = jasmine.createSpy('quoted');
		component.quoted.subscribe(quoted);
		opened.next(offer());
		component.onReplace();
		fixture.detectChanges();
		expect(screen('orc-ecash-subsection-wallet-offer-new')).not.toBeNull();
		expect(screen('orc-ecash-subsection-wallet-mint-quote')!.inert).toBeTrue();

		const fresh = offer({id: 'offer-2', amount: 2100});
		component.onReplaced(fresh);
		fixture.detectChanges();
		expect(screen('orc-ecash-subsection-wallet-offer-new')).toBeNull();
		expect(screen('orc-ecash-subsection-wallet-mint-quote')!.inert).toBeFalse();
		expect(component.quote()).toBe(fresh);
		expect(quoted).toHaveBeenCalledWith(fresh);
	});
});
