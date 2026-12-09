/* Core Dependencies */
import {signal} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Vendor Dependencies */
import {NEVER} from 'rxjs';
/* Application Dependencies */
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';
import {FORM_PANEL_DATA} from '@client/modules/form/services/form-panel/form-panel.types';
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';
/* Native Dependencies */
import {OrcEcashSubsectionWalletModule} from '@client/modules/ecash/modules/ecash-subsection-wallet/ecash-subsection-wallet.module';
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
import {EcashMintQuote} from '@client/modules/ecash/classes/ecash-mint-quote.class';
import {EcashDirection} from '@client/modules/ecash/modules/ecash-general/types/ecash-general.types';
import {EcashSendReceivePanelData} from '@client/modules/ecash/modules/ecash-subsection-wallet/types/ecash-subsection-wallet.types';
/* Shared Dependencies */
import {WalletOperationState, WalletOperationType} from '@shared/generated.types';
/* Local Dependencies */
import {EcashSubsectionWalletSendReceiveComponent} from './ecash-subsection-wallet-send-receive.component';

describe('EcashSubsectionWalletSendReceiveComponent', () => {
	let component: EcashSubsectionWalletSendReceiveComponent;
	let fixture: ComponentFixture<EcashSubsectionWalletSendReceiveComponent>;
	let changed: jasmine.Spy;
	let quoted: jasmine.Spy;
	let motion: {go: jasmine.Spy};

	const NUTS = {nut4: {disabled: false, methods: []}, nut5: {disabled: false, methods: []}};
	const kelp = new EcashMint({
		id: 'kelp',
		urls: ['https://mint.kelp.example'],
		is_orchard: false,
		created_at: 0,
		info: {name: 'Kelp Mint', nuts: NUTS},
	});
	const bolt11 = (id: string, name: string): EcashMint =>
		new EcashMint({
			id,
			urls: [],
			is_orchard: false,
			created_at: 0,
			info: {name, nuts: {nut4: {disabled: false, methods: [{method: 'bolt11', unit: 'sat'}]}, nut5: NUTS.nut5}},
		});
	const options = (): HTMLButtonElement[] => Array.from(fixture.nativeElement.querySelectorAll('[role="radio"]'));
	const button = (text: string): HTMLButtonElement =>
		Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find((item) => item.textContent?.includes(text))!;

	const configure = async (
		direction: EcashDirection,
		balances: EcashBalance[],
		mints: EcashMint[] = [kelp],
		callbacks: Partial<EcashSendReceivePanelData> = {},
	) => {
		changed = jasmine.createSpy('changed');
		quoted = jasmine.createSpy('quoted');
		motion = {go: jasmine.createSpy('go').and.callFake((_nav: string, change: () => void) => change())};
		const data: EcashSendReceivePanelData = {
			direction,
			mints: signal(mints),
			balances: signal(balances),
			unit: 'sat',
			sent: null,
			token: null,
			changed,
			quoted,
			failed: jasmine.createSpy('failed'),
			receive: jasmine.createSpy('receive'),
			issue: null,
			add_url: null,
			...callbacks,
		};
		await TestBed.configureTestingModule({
			imports: [OrcEcashSubsectionWalletModule],
			providers: [
				{provide: FORM_PANEL_DATA, useValue: data},
				{provide: FormPanelRef, useValue: {close: jasmine.createSpy('close'), setResult: jasmine.createSpy('setResult')}},
				{
					provide: EcashService,
					useValue: {
						loadOperationToken: () => NEVER,
						watchOperation: () => NEVER,
						watchMintQuote: () => NEVER,
						openMintQuote: () => NEVER,
					},
				},
				{provide: FormPanelMotionService, useValue: motion},
			],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashSubsectionWalletSendReceiveComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	};

	describe('receiving', () => {
		beforeEach(() => configure('receive', []));

		it('should create', () => {
			expect(component).toBeTruthy();
		});

		it('opens on receiving a token, listing what receiving offers', () => {
			expect(component.method()).toBe('ecash');
			expect(component.methods_title).toBe('Receive with');
			expect(component.options().map((option) => option.description)).toEqual(['Paste or scan a token']);
		});

		it('picks a method from the list one level deeper, with the screen under it stepped away, and returns to its screens', () => {
			component.onMethods();
			fixture.detectChanges();
			expect(motion.go).toHaveBeenCalledWith('forward', jasmine.any(Function));
			expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-receive-token').inert).toBeTrue();
			expect(options()[0].getAttribute('aria-checked')).toBe('true');

			options()[0].click();
			fixture.detectChanges();
			expect(component.picking()).toBeFalse();
			expect(options().length).toBe(0);
			expect(motion.go).toHaveBeenCalledWith('back', jasmine.any(Function));
			expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-receive-token').inert).toBeFalse();
		});
	});

	describe('receiving by Lightning', () => {
		const fern = bolt11('fern', 'Fern Mint');
		const cedar = bolt11('cedar', 'Cedar Mint');
		const quote = new EcashMintQuote({
			id: 'quote-1',
			mint_id: 'cedar',
			method: 'bolt11',
			unit: 'sat',
			request: 'lnbc50u1fake',
			amount: 5000,
			expiry: 4_000_000_000,
			amount_paid: 0,
			received: 0,
			payments: 0,
			final: false,
			latest: false,
			deposits: [],
			created_at: 0,
			updated_at: 0,
		});
		const screen = (selector: string): HTMLElement | null => fixture.nativeElement.querySelector(selector);

		beforeEach(() => configure('receive', [new EcashBalance({mint_id: 'cedar', unit: 'sat', balance: 900})], [kelp, fern, cedar]));

		it('lists BOLT 11 once a wallet mint takes it, opening its form on the mint holding the most in the page unit', () => {
			expect(component.options().map((option) => option.method)).toEqual(['ecash', 'bolt11']);
			component.onPick('bolt11');
			fixture.detectChanges();
			expect(component.receive_target()).toEqual({mint: cedar, unit: 'sat'});
			expect(screen('orc-ecash-subsection-wallet-receive-token')).toBeNull();
			expect(screen('orc-ecash-subsection-wallet-mint-quote-new')).not.toBeNull();
		});

		it('shows the invoice made one level deeper over the form, which keeps what was entered for the way back', () => {
			component.onPick('bolt11');
			component.onQuoted(quote);
			fixture.detectChanges();
			expect(motion.go).toHaveBeenCalledWith('forward', jasmine.any(Function));
			expect(quoted).toHaveBeenCalledOnceWith(quote);
			expect(screen('orc-ecash-subsection-wallet-mint-quote')).not.toBeNull();
			expect(screen('orc-ecash-subsection-wallet-mint-quote-new')!.inert).toBeTrue();

			component.onQuoteBack();
			fixture.detectChanges();
			expect(screen('orc-ecash-subsection-wallet-mint-quote')).toBeNull();
			expect(screen('orc-ecash-subsection-wallet-mint-quote-new')!.inert).toBeFalse();
		});
	});

	describe('receiving by offer or address', () => {
		const birch = new EcashMint({
			id: 'birch',
			urls: [],
			is_orchard: false,
			created_at: 0,
			info: {
				name: 'Birch Mint',
				nuts: {
					nut4: {
						disabled: false,
						methods: [
							{method: 'bolt12', unit: 'sat'},
							{method: 'onchain', unit: 'sat'},
						],
					},
					nut5: NUTS.nut5,
				},
			},
		});

		beforeEach(() => configure('receive', [], [kelp, birch]));

		it('lists BOLT 12 and ONCHAIN once a wallet mint takes them, each opening straight on that mint’s latest', () => {
			expect(component.options().map((option) => option.method)).toEqual(['ecash', 'bolt12', 'onchain']);
			for (const method of ['bolt12', 'onchain'] as const) {
				component.onPick(method);
				fixture.detectChanges();
				expect(component.receive_target()).toEqual({mint: birch, unit: 'sat'});
				expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-mint-quote-latest')).not.toBeNull();
				expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-mint-quote-new')).toBeNull();
			}
		});
	});

	describe('sending', () => {
		it('opens on a token from the mint holding the most, then shows the token made and tells the page', async () => {
			await configure('send', [new EcashBalance({mint_id: 'kelp', unit: 'sat', balance: 3150})]);
			expect(component.send_start).toEqual({mint: kelp, unit: 'sat'});
			expect(component.methods_title).toBe('Send with');
			expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-send-token')).not.toBeNull();

			const operation = new EcashOperation({
				id: 'op-1',
				mint_id: 'kelp',
				type: WalletOperationType.Send,
				state: WalletOperationState.Pending,
				unit: 'sat',
				amount: 2100,
				created_at: 0,
				updated_at: 0,
			});
			component.onSent(operation);
			fixture.detectChanges();
			expect(changed).toHaveBeenCalledWith(operation);
			expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-sent-token')).not.toBeNull();
		});

		it('opens on Pay to once a wallet mint pays out, from the mint holding the most, with tokens and BOLT 11 in the list', async () => {
			const pays = new EcashMint({
				id: 'kelp',
				urls: ['https://mint.kelp.example'],
				is_orchard: false,
				created_at: 0,
				info: {name: 'Kelp Mint', nuts: {nut4: NUTS.nut4, nut5: {disabled: false, methods: [{method: 'bolt11', unit: 'sat'}]}}},
			});
			await configure('send', [new EcashBalance({mint_id: 'kelp', unit: 'sat', balance: 3150})], [pays]);
			expect(component.method()).toBe('auto');
			expect(component.options().map((option) => option.method)).toEqual(['auto', 'ecash', 'bolt11']);
			expect(component.pay_start).toEqual({mint: pays, unit: 'sat'});
			expect(component.pay_kinds()).toEqual(['bolt11']);
			expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-pay-to')).not.toBeNull();
			expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-send-token')).toBeNull();

			component.onPick('ecash');
			fixture.detectChanges();
			expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-send-token')).not.toBeNull();
			expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-pay-to')).toBeNull();

			component.onPick('bolt11');
			fixture.detectChanges();
			expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-pay-to')).not.toBeNull();
			expect(component.pay_kinds()).toEqual(['bolt11']);
		});

		it('opens a send reopened from activity straight on its token', async () => {
			const sent = new EcashOperation({
				id: 'op-1',
				mint_id: 'kelp',
				type: WalletOperationType.Send,
				state: WalletOperationState.Pending,
				unit: 'sat',
				amount: 2100,
				created_at: 0,
				updated_at: 0,
			});
			await configure('send', [new EcashBalance({mint_id: 'kelp', unit: 'sat', balance: 3150})], [kelp], {sent});
			expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-send-token')).toBeNull();
			expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-sent-token')).not.toBeNull();
		});

		it('says there is nothing to send while the wallet holds no ecash, offering to receive some', async () => {
			const receive = jasmine.createSpy('receive');
			await configure('send', [], [kelp], {receive});
			expect(fixture.nativeElement.textContent).toContain('Nothing to send yet');
			expect(fixture.nativeElement.textContent).not.toContain('Issue ecash');

			button('Receive ecash').click();
			expect(receive).toHaveBeenCalled();
		});

		it('offers issuing as well when the user can issue', async () => {
			const issue = jasmine.createSpy('issue');
			await configure('send', [], [kelp], {issue});
			expect(fixture.nativeElement.textContent).toContain('or issue it from your mint');

			button('Issue ecash').click();
			expect(issue).toHaveBeenCalled();
		});

		it('says tokens need a public URL when only a mint without one holds ecash, pointing an admin to Mint info', async () => {
			const add_url = jasmine.createSpy('add_url');
			const orchard = new EcashMint({
				id: 'orchard',
				urls: [],
				is_orchard: true,
				created_at: 0,
				info: {name: 'Harbor Mint', nuts: NUTS},
			});
			await configure('send', [new EcashBalance({mint_id: 'orchard', unit: 'sat', balance: 48000})], [orchard], {add_url});
			expect(fixture.nativeElement.textContent).toContain('Tokens need a public URL');
			expect(fixture.nativeElement.textContent).toContain('Harbor Mint has no public URL');
			expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-send-token')).toBeNull();

			button('Add a URL in Mint info').click();
			expect(add_url).toHaveBeenCalled();
		});
	});
});
