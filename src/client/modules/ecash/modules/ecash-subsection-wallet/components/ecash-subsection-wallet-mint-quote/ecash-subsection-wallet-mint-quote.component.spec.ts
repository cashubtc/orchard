/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {Clipboard} from '@angular/cdk/clipboard';
/* Vendor Dependencies */
import {DateTime} from 'luxon';
import {Subject, of, throwError} from 'rxjs';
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
import {OrchardEcashMintQuote} from '@shared/generated.types';
/* Local Dependencies */
import {EcashSubsectionWalletMintQuoteComponent} from './ecash-subsection-wallet-mint-quote.component';

describe('EcashSubsectionWalletMintQuoteComponent', () => {
	let component: EcashSubsectionWalletMintQuoteComponent;
	let fixture: ComponentFixture<EcashSubsectionWalletMintQuoteComponent>;
	let ecash_service: {watchMintQuote: jasmine.Spy; newMintQuote: jasmine.Spy};
	let clipboard: {copy: jasmine.Spy};
	let panel_ref: {close: jasmine.Spy; setResult: jasmine.Spy};
	let watched: Subject<EcashMintQuote>;

	const cedar = new EcashMint({
		id: 'cedar',
		urls: [],
		is_orchard: false,
		created_at: 0,
		info: {name: 'Cedar Mint', nuts: {nut4: {disabled: false, methods: []}, nut5: {disabled: false, methods: []}}},
	});
	const invoice = (changes: Partial<OrchardEcashMintQuote> = {}): EcashMintQuote =>
		new EcashMintQuote({
			id: 'quote-1',
			mint_id: 'cedar',
			method: 'bolt11',
			unit: 'sat',
			request: 'lnbc50u1fake',
			amount: 5000,
			description: 'Coffee',
			expiry: DateTime.now().toUnixInteger() + 582,
			amount_paid: 0,
			received: 0,
			payments: 0,
			final: false,
			latest: false,
			deposits: [],
			created_at: 0,
			updated_at: 0,
			...changes,
		});
	const text = (): string => fixture.nativeElement.textContent.replace(/\s+/g, ' ');
	const submit = (): HTMLButtonElement => fixture.nativeElement.querySelector('.ecash-mint-quote-submit');
	const fact = (label: string): string =>
		Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('orc-ecash-subsection-wallet-fact'))
			.find((element) => element.textContent?.includes(label))!
			.textContent!.replace(/\s+/g, ' ');

	beforeEach(async () => {
		watched = new Subject<EcashMintQuote>();
		ecash_service = {
			watchMintQuote: jasmine.createSpy('watchMintQuote').and.returnValue(watched),
			newMintQuote: jasmine.createSpy('newMintQuote'),
		};
		clipboard = {copy: jasmine.createSpy('copy').and.returnValue(true)};
		panel_ref = {close: jasmine.createSpy('close'), setResult: jasmine.createSpy('setResult')};
		await TestBed.configureTestingModule({
			imports: [OrcEcashSubsectionWalletModule],
			providers: [
				{provide: EcashService, useValue: ecash_service},
				{provide: Clipboard, useValue: clipboard},
				{provide: FormPanelRef, useValue: panel_ref},
				{provide: FormPanelMotionService, useValue: {go: (_nav: string, change: () => void) => change()}},
			],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashSubsectionWalletMintQuoteComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('quote', invoice());
		fixture.componentRef.setInput('mints', [cedar]);
		fixture.componentRef.setInput('balances', [new EcashBalance({mint_id: 'cedar', unit: 'sat', balance: 5900})]);
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('shows the invoice as a QR with its amount, time left, mint and description, watching it', () => {
		expect(fixture.nativeElement.querySelector('orc-graphic-qr')).not.toBeNull();
		expect(text()).toContain('Lightning invoice');
		expect(text()).toContain('5,000');
		expect(text()).toContain('Expires in 9m');
		expect(text()).toContain('Cedar Mint');
		expect(text()).toContain('Coffee');
		expect(ecash_service.watchMintQuote).toHaveBeenCalledOnceWith('quote-1');
	});

	it('copies the invoice', () => {
		submit().click();
		fixture.detectChanges();
		expect(clipboard.copy).toHaveBeenCalledWith('lnbc50u1fake');
		expect(text()).toContain('Copied');
	});

	it('turns to Received once its ecash lands', () => {
		watched.next(invoice({amount_paid: 5000}));
		fixture.detectChanges();
		expect(text()).toContain('Receiving…');
		expect(text()).not.toContain('Balance at this mint');

		watched.next(invoice({amount_paid: 5000, received: 5000}));
		watched.next(invoice({amount_paid: 5000, received: 5000, final: true}));
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('.orc-form-panel-title').textContent.trim()).toBe('Receive');
		expect(text()).toContain('Received');
		expect(text()).toContain('Balance at this mint');
		expect(fixture.nativeElement.querySelector('button[aria-label="Back"]')).toBeNull();

		submit().click();
		expect(panel_ref.close).toHaveBeenCalled();
	});

	it('fades an invoice nobody paid in time, offering a new one on the same terms in its place', () => {
		const renewed = jasmine.createSpy('renewed');
		component.renewed.subscribe(renewed);
		fixture.componentRef.setInput('quote', invoice({id: 'quote-0', expiry: DateTime.now().toUnixInteger() - 10}));
		fixture.detectChanges();
		expect(text()).toContain('Expired');
		expect(fixture.nativeElement.querySelector('.ecash-mint-quote-qr-expired')).not.toBeNull();
		expect(submit().textContent?.replace(/\s+/g, ' ')).toContain('New invoice for');
		expect(submit().querySelector('mat-icon')?.textContent).toBe('refresh');

		ecash_service.newMintQuote.and.returnValue(of(invoice({id: 'quote-2'})));
		submit().click();
		fixture.detectChanges();
		expect(ecash_service.newMintQuote).toHaveBeenCalledOnceWith({
			mint_id: 'cedar',
			method: 'bolt11',
			unit: 'sat',
			amount: 5000,
			description: 'Coffee',
		});
		expect(text()).toContain('Expires in 9m');
		expect(fixture.nativeElement.querySelector('.ecash-mint-quote-qr-expired')).toBeNull();
		expect(renewed).toHaveBeenCalledOnceWith(jasmine.objectContaining({id: 'quote-2'}));
		expect(ecash_service.watchMintQuote).toHaveBeenCalledWith('quote-2');
	});

	it('says why a new invoice was refused, in the mint’s own words', () => {
		fixture.componentRef.setInput('quote', invoice({expiry: DateTime.now().toUnixInteger() - 10}));
		fixture.detectChanges();
		const details = 'Minting is disabled';
		ecash_service.newMintQuote.and.returnValue(
			throwError(() => new OrchardErrors([{message: 'EcashWalletError', extensions: {code: 70001, details}}])),
		);
		submit().click();
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(details);
		expect(submit().disabled).toBeFalse();
	});

	it('goes back to the form', () => {
		const back = jasmine.createSpy('back');
		component.back.subscribe(back);
		fixture.nativeElement.querySelector('button[aria-label="Back"]').click();
		expect(back).toHaveBeenCalled();
	});

	describe('reusable method', () => {
		const offer = (changes: Partial<OrchardEcashMintQuote> = {}): EcashMintQuote =>
			invoice({
				id: 'offer-1',
				method: 'bolt12',
				request: 'lno1fake',
				amount: null,
				description: 'Tips',
				expiry: null,
				latest: true,
				...changes,
			});
		const link = (): HTMLButtonElement =>
			Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find(
				(button) => !button.classList.contains('ecash-mint-quote-submit') && button.textContent?.includes('New offer'),
			)!;

		beforeEach(() => {
			fixture.componentRef.setInput('quote', offer());
			fixture.detectChanges();
		});

		it('is the screen receiving opens on, for any amount, with its total in place of the mint', () => {
			expect(fixture.nativeElement.querySelector('.orc-form-panel-title').textContent.trim()).toBe('Receive');
			expect(fixture.nativeElement.querySelector('button[aria-label="Back"]')).toBeNull();
			expect(text()).toContain('Any amount');
			expect(text()).toContain('Nothing yet');
			expect(fixture.nativeElement.querySelector('.ecash-mint-quote-status')).toBeNull();
			expect(text()).toContain('Tips');
			expect(text()).not.toContain('Cedar Mint');
			expect(submit().textContent).toContain('Copy offer');
		});

		it('stays on the offer as payments land, rolling its total', () => {
			watched.next(offer({amount_paid: 1000}));
			fixture.detectChanges();
			expect(fact('Total received')).toContain('Receiving…');

			watched.next(offer({amount_paid: 1000, received: 1000, payments: 1}));
			fixture.detectChanges();
			expect(text()).toContain('1,000 · 1 payment');
			expect(text()).not.toContain('Receiving…');
			expect(text()).not.toContain('Balance at this mint');
			expect(submit().textContent).toContain('Copy offer');

			watched.next(offer({amount_paid: 3500, received: 3500, payments: 2}));
			fixture.detectChanges();
			expect(text()).toContain('3,500 · 2 payments');
		});

		it('asks for a new one on other terms', () => {
			const replace = jasmine.createSpy('replace');
			component.replace.subscribe(replace);
			link().click();
			expect(replace).toHaveBeenCalled();
		});

		it('counts down after payments, and once it expires offers a new one with no amount to name', () => {
			fixture.componentRef.setInput(
				'quote',
				offer({expiry: DateTime.now().toUnixInteger() + 582, amount_paid: 1000, received: 1000}),
			);
			fixture.detectChanges();
			expect(text()).toContain('Expires in 9m');

			fixture.componentRef.setInput('quote', offer({expiry: DateTime.now().toUnixInteger() - 10, amount_paid: 1000, received: 1000}));
			fixture.detectChanges();
			expect(text()).toContain('Expired');
			expect(submit().textContent).toContain('New offer');
			expect(submit().textContent).not.toContain('for');
		});
	});

	describe('amountless method', () => {
		const onchain_cedar = new EcashMint({
			id: 'cedar',
			urls: [],
			is_orchard: false,
			created_at: 0,
			info: {
				name: 'Cedar Mint',
				nuts: {
					nut4: {disabled: false, methods: [{method: 'onchain', unit: 'sat', min_amount: 1000, options: {confirmations: 6}}]},
					nut5: {disabled: false, methods: []},
				},
			},
		});
		const address = (changes: Partial<OrchardEcashMintQuote> = {}): EcashMintQuote =>
			invoice({
				id: 'address-1',
				method: 'onchain',
				request: 'bcrt1qxy2kgdygjrsqtzq',
				amount: null,
				description: null,
				expiry: null,
				latest: true,
				...changes,
			});

		beforeEach(() => {
			fixture.componentRef.setInput('mints', [onchain_cedar]);
			fixture.componentRef.setInput('quote', address());
			fixture.detectChanges();
		});

		it('shows the whole address as the first fact, wrapping, with the mint’s minimum, waiting for a deposit, and offers no new one', () => {
			const first: HTMLElement = fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-fact');
			expect(first.textContent).toContain('Address');
			expect(first.classList).toContain('ecash-fact-wrap');
			expect(first.classList).not.toContain('ecash-fact-stacked');
			expect(first.querySelector('orc-graphic-address')!.textContent).toBe('bcrt1qxy2kgdygjrsqtzq');
			expect(fixture.nativeElement.querySelectorAll('orc-graphic-address').length).toBe(1);
			expect(text()).not.toContain('Any amount');
			expect(text()).not.toContain('Total received');
			expect(fact('Status')).toContain('Waiting for deposit');
			expect(fact('Minimum')).toContain('1,000');
			expect(text()).not.toContain('New address');
			expect(submit().textContent).toContain('Copy address');
		});

		it('rolls its status in place as a deposit confirms, is minted and lands, staying on the address', () => {
			watched.next(address({deposits: [{amount: 50000, confirmations: 1, txid: 'tx-1'}]}));
			fixture.detectChanges();
			expect(fact('Status')).toContain('50,000 · 1 of 6 confirmations');

			watched.next(address({amount_paid: 50000}));
			fixture.detectChanges();
			expect(fact('Status')).toContain('Receiving…');

			watched.next(address({amount_paid: 50000, received: 50000, payments: 1}));
			fixture.detectChanges();
			expect(fact('Status')).toContain('Received');
			expect(fact('Status')).toContain('50,000');
			expect(text()).not.toContain('Balance at this mint');
			expect(submit().textContent).toContain('Copy address');
		});

		it('says once the count is reached that it waits on the mint', () => {
			watched.next(address({deposits: [{amount: 50000, confirmations: 6, txid: 'tx-1'}]}));
			fixture.detectChanges();
			expect(fact('Status')).toContain('50,000 · confirmed, waiting for the mint');
		});

		it('names a deposit under the minimum, which the mint never credits, counting only those it will', () => {
			watched.next(address({deposits: [{amount: 500, confirmations: 2, txid: 'tx-1'}]}));
			fixture.detectChanges();
			expect(fact('Status')).toContain('500 · under the');
			expect(fact('Status')).toContain('1,000 minimum');
			expect(fact('Status')).not.toContain('confirmations');

			watched.next(
				address({
					deposits: [
						{amount: 500, confirmations: 3, txid: 'tx-1'},
						{amount: 20000, confirmations: 1, txid: 'tx-2'},
					],
				}),
			);
			fixture.detectChanges();
			expect(fact('Status')).toContain('20,000 · 1 of 6 confirmations');
		});
	});
});
