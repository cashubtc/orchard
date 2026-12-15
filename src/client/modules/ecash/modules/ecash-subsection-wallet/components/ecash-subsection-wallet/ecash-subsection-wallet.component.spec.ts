/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {Location} from '@angular/common';
import {Router} from '@angular/router';
/* Vendor Dependencies */
import {Subject, of} from 'rxjs';
/* Application Dependencies */
import {SettingAppService} from '@client/modules/settings/services/setting-app/setting-app.service';
import {BitcoinService} from '@client/modules/bitcoin/services/bitcoin/bitcoin.service';
import {BitcoinOraclePrice} from '@client/modules/bitcoin/classes/bitcoin-oracle-price.class';
import {CrewService} from '@client/modules/crew/services/crew/crew.service';
import {User} from '@client/modules/crew/classes/user.class';
import {FormPanelService} from '@client/modules/form/services/form-panel';
import {MintService} from '@client/modules/mint/services/mint/mint.service';
import {MintReserves} from '@client/modules/mint/classes/mint-reserves.class';
/* Native Dependencies */
import {OrcEcashSubsectionWalletModule} from '@client/modules/ecash/modules/ecash-subsection-wallet/ecash-subsection-wallet.module';
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashMintStatus} from '@client/modules/ecash/classes/ecash-mint-status.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
import {EcashMintQuote} from '@client/modules/ecash/classes/ecash-mint-quote.class';
import {EcashSeed} from '@client/modules/ecash/classes/ecash-seed.class';
import {EcashGeneralBackupComponent} from '@client/modules/ecash/modules/ecash-general/components/ecash-general-backup/ecash-general-backup.component';
import {EcashWalletIntent} from '@client/modules/ecash/modules/ecash-general/types/ecash-general.types';
import {EcashSubsectionWalletIssueComponent} from '@client/modules/ecash/modules/ecash-subsection-wallet/components/ecash-subsection-wallet-issue/ecash-subsection-wallet-issue.component';
import {EcashSubsectionWalletMintAddComponent} from '@client/modules/ecash/modules/ecash-subsection-wallet/components/ecash-subsection-wallet-mint-add/ecash-subsection-wallet-mint-add.component';
import {EcashSubsectionWalletMintViewComponent} from '@client/modules/ecash/modules/ecash-subsection-wallet/components/ecash-subsection-wallet-mint-view/ecash-subsection-wallet-mint-view.component';
import {EcashSubsectionWalletSendReceiveComponent} from '@client/modules/ecash/modules/ecash-subsection-wallet/components/ecash-subsection-wallet-send-receive/ecash-subsection-wallet-send-receive.component';
/* Shared Dependencies */
import {UserRole, WalletOperationState, WalletOperationType} from '@shared/generated.types';
/* Local Dependencies */
import {EcashSubsectionWalletComponent} from './ecash-subsection-wallet.component';

describe('EcashSubsectionWalletComponent', () => {
	let component: EcashSubsectionWalletComponent;
	let fixture: ComponentFixture<EcashSubsectionWalletComponent>;
	let oracle_enabled: boolean;
	let role: UserRole;

	const balances = [new EcashBalance({mint_id: 'mint-1', unit: 'sat', balance: 2100})];
	const mints = [
		new EcashMint({
			id: 'mint-1',
			urls: ['https://mint.orchard.example'],
			is_orchard: true,
			created_at: 0,
			info: {
				name: 'Orchard Mint',
				nuts: {nut4: {disabled: false, methods: [{method: 'bolt11', unit: 'sat'}]}, nut5: {disabled: false, methods: []}},
			},
		}),
	];
	const operation = new EcashOperation({
		id: 'op-1',
		mint_id: 'mint-1',
		type: WalletOperationType.Issue,
		state: WalletOperationState.Finalized,
		unit: 'sat',
		amount: 2100,
		created_at: 0,
		updated_at: 0,
	});
	const ecash_service = {
		loadBalances: jasmine.createSpy('loadBalances').and.returnValue(of(balances)),
		loadMints: jasmine.createSpy('loadMints').and.returnValue(of(mints)),
		loadMintStatuses: jasmine.createSpy('loadMintStatuses').and.returnValue(of([])),
		getOperationsData: jasmine.createSpy('getOperationsData'),
		watchSettled: jasmine.createSpy('watchSettled'),
		watchOperation: jasmine.createSpy('watchOperation'),
		watchEnded: jasmine.createSpy('watchEnded'),
		watchMintQuote: jasmine.createSpy('watchMintQuote'),
		clearBalancesCache: jasmine.createSpy('clearBalancesCache'),
		clearMintsCache: jasmine.createSpy('clearMintsCache'),
		loadSeed: jasmine.createSpy('loadSeed'),
	};
	const reserves = new MintReserves({liabilities: [{unit: 'sat', amount: 2100}], sources: [], reserves: 50_000, partial: false});
	const mint_service = {
		clearSolvencyCache: jasmine.createSpy('clearSolvencyCache'),
		loadMintReserves: jasmine.createSpy('loadMintReserves').and.returnValue(of(reserves)),
	};
	const form_panel_service = {open: jasmine.createSpy('open'), close: jasmine.createSpy('close')};
	const price = new BitcoinOraclePrice({date: 0, price: 100_000});
	const bitcoin_service = {loadBitcoinOraclePrice: jasmine.createSpy('loadBitcoinOraclePrice').and.returnValue(of(price))};

	/** Renders the page, arriving with what a linking page asked it to open, if anything */
	const create = async (intent: EcashWalletIntent | null = null) => {
		await TestBed.configureTestingModule({
			imports: [OrcEcashSubsectionWalletModule],
			providers: [
				{provide: EcashService, useValue: ecash_service},
				{provide: MintService, useValue: mint_service},
				{provide: FormPanelService, useValue: form_panel_service},
				{provide: BitcoinService, useValue: bitcoin_service},
				{
					provide: CrewService,
					useValue: {user$: of(new User({id: 'user-1', name: 'satoshi', role, active: true, created_at: 0}))},
				},
				{
					provide: SettingAppService,
					useValue: {getSetting: jasmine.createSpy('getSetting').and.callFake(() => ({value: oracle_enabled}))},
				},
			],
		}).compileComponents();
		if (intent) {
			spyOn(TestBed.inject(Location), 'getState').and.returnValue({navigationId: 2, ecash: intent});
			spyOn(TestBed.inject(Location), 'replaceState');
		}

		fixture = TestBed.createComponent(EcashSubsectionWalletComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	};

	beforeEach(() => {
		oracle_enabled = false;
		role = UserRole.Reader;
		bitcoin_service.loadBitcoinOraclePrice.calls.reset();
		ecash_service.watchMintQuote.calls.reset();
		ecash_service.watchOperation.calls.reset();
		ecash_service.watchEnded.calls.reset();
		ecash_service.loadBalances.and.returnValue(of(balances));
		ecash_service.loadMintStatuses.and.returnValue(of([]));
		ecash_service.loadSeed.and.returnValue(of(new EcashSeed({created_at: 1, backed_up_at: null})));
		ecash_service.getOperationsData.and.returnValue(of({operations: [operation], count: 1}));
	});

	it('should create', async () => {
		await create();
		expect(component).toBeTruthy();
	});

	it('stacks the cards in one column off desktop, and in two independent columns on desktop', async () => {
		await create();
		const selector =
			'orc-ecash-general-balance, orc-ecash-general-actions, orc-ecash-subsection-wallet-mints, orc-ecash-subsection-wallet-activity';
		const cards = (root: Element) => Array.from(root.querySelectorAll(selector), (card) => card.localName.split('-').at(-1));

		component.device_type.set('mobile');
		fixture.detectChanges();
		expect(cards(fixture.nativeElement)).toEqual(['balance', 'actions', 'mints', 'activity']);

		component.device_type.set('desktop');
		fixture.detectChanges();
		expect(Array.from(fixture.nativeElement.querySelectorAll('.ecash-wallet-column'), cards)).toEqual([
			['balance', 'mints'],
			['actions', 'activity'],
		]);
	});

	it('loads the wallet balances', async () => {
		await create();
		expect(component.balances()).toEqual(balances);
		expect(component.loading_balances()).toBeFalse();
	});

	it('loads the wallet mints and their statuses', async () => {
		await create();
		expect(component.mints()).toEqual(mints);
		expect(component.loading_mints()).toBeFalse();
		expect(component.mint_statuses()).toEqual([]);
		expect(component.loading_mint_statuses()).toBeFalse();
	});

	it('offers sending once the mints and balances have loaded', async () => {
		const loaded = new Subject<EcashBalance[]>();
		ecash_service.loadBalances.and.returnValue(loaded);
		await create();
		expect(component.can_send()).toBeFalse();

		loaded.next(balances);
		expect(component.can_send()).toBeTrue();
	});

	it('loads the latest operations for the activity summary', async () => {
		await create();
		expect(ecash_service.getOperationsData).toHaveBeenCalledWith({page: 0, page_size: 8});
		expect(component.operations()).toEqual([operation]);
		expect(component.loading_operations()).toBeFalse();
	});

	it("loads the Orchard mint's reserves for any user", async () => {
		await create();
		expect(component.mint_reserves()).toEqual(reserves);
	});

	it('hides issuing from non-admins', async () => {
		await create();
		expect(component.can_issue()).toBeFalse();
	});

	it('offers issuing to admins with the Orchard mint in their wallet', async () => {
		role = UserRole.Admin;
		await create();
		expect(component.can_issue()).toBeTrue();
		expect(component.issue_blocked()).toBeNull();
	});

	it('opens the issue panel on the Orchard mint, and refreshes balances, reserves and activity once ecash is issued', async () => {
		role = UserRole.Admin;
		await create();
		ecash_service.loadBalances.calls.reset();
		ecash_service.getOperationsData.calls.reset();
		mint_service.loadMintReserves.calls.reset();
		form_panel_service.open.and.returnValue({afterClosed: () => of(operation)});

		component.onIssue();
		const [panel, {data}] = form_panel_service.open.calls.mostRecent().args;
		expect(panel).toBe(EcashSubsectionWalletIssueComponent);
		expect(data.mint).toBe(mints[0]);
		expect(data.reserves()).toBe(reserves);
		expect(data.status().state).toBe('disabled');
		expect(data.balances()).toEqual(balances);
		expect(data.unit).toBe('sat');
		expect(component.selected_unit()).toBe('sat');
		expect(mint_service.clearSolvencyCache).toHaveBeenCalled();
		expect(ecash_service.clearBalancesCache).toHaveBeenCalled();
		expect(ecash_service.loadBalances).toHaveBeenCalled();
		expect(mint_service.loadMintReserves).toHaveBeenCalled();
		expect(ecash_service.getOperationsData).toHaveBeenCalled();
	});

	it('opens the receive panel on the live mints and balances, in the unit the card shows, reloading what a receive changed as it lands', async () => {
		await create();
		form_panel_service.open.and.returnValue({afterClosed: () => of(false)});
		component.onReceive();
		const [panel, {data}] = form_panel_service.open.calls.mostRecent().args;
		expect(panel).toBe(EcashSubsectionWalletSendReceiveComponent);
		expect(data.direction).toBe('receive');
		expect(data.mints()).toEqual(mints);
		expect(data.balances()).toEqual(balances);
		expect(data.unit).toBe('sat');

		ecash_service.loadMints.calls.reset();
		ecash_service.loadBalances.calls.reset();
		ecash_service.loadMintStatuses.calls.reset();
		ecash_service.getOperationsData.calls.reset();
		data.changed(new EcashOperation({...operation, type: WalletOperationType.Receive, unit: 'usd'}));
		expect(component.selected_unit()).toBe('usd');
		expect(ecash_service.clearMintsCache).toHaveBeenCalled();
		expect(ecash_service.clearBalancesCache).toHaveBeenCalled();
		expect(ecash_service.loadMints).toHaveBeenCalled();
		expect(ecash_service.loadBalances).toHaveBeenCalled();
		expect(ecash_service.getOperationsData).toHaveBeenCalled();
		expect(ecash_service.loadMintStatuses).toHaveBeenCalledOnceWith('mint-1');
	});

	it('opens the send panel on the unit the page shows, live on the same mints and balances, reloading balances and activity once a send fails', async () => {
		await create();
		const held = [...balances, new EcashBalance({mint_id: 'mint-1', unit: 'usd', balance: 500})];
		component.balances.set(held);
		component.onSelectUnit('usd');
		form_panel_service.open.and.returnValue({afterClosed: () => of(false)});
		component.onSend();
		const [panel, {data}] = form_panel_service.open.calls.mostRecent().args;
		expect(panel).toBe(EcashSubsectionWalletSendReceiveComponent);
		expect(data.direction).toBe('send');
		expect(data.unit).toBe('usd');
		expect(data.balances()).toEqual(held);

		ecash_service.clearBalancesCache.calls.reset();
		ecash_service.loadBalances.calls.reset();
		ecash_service.getOperationsData.calls.reset();
		data.failed();
		expect(ecash_service.clearBalancesCache).toHaveBeenCalled();
		expect(ecash_service.loadBalances).toHaveBeenCalled();
		expect(ecash_service.getOperationsData).toHaveBeenCalled();
		expect(data.issue).toBeNull();
		expect(data.add_url).toBeNull();
	});

	it('lets an admin go from the send panel to receiving, issuing or Mint info', async () => {
		role = UserRole.Admin;
		await create();
		const router = TestBed.inject(Router);
		spyOn(router, 'navigate').and.resolveTo(true);
		form_panel_service.open.and.returnValue({afterClosed: () => of(false)});
		component.onSend();
		const [, {data}] = form_panel_service.open.calls.mostRecent().args;

		data.receive();
		expect(form_panel_service.open.calls.mostRecent().args[1].data.direction).toBe('receive');
		data.issue();
		expect(form_panel_service.open.calls.mostRecent().args[0]).toBe(EcashSubsectionWalletIssueComponent);
		data.add_url();
		expect(form_panel_service.close).toHaveBeenCalled();
		expect(router.navigate).toHaveBeenCalledWith(['/mint', 'info']);
	});

	it('reloads the activity when the receive panel closes while a receive still runs', async () => {
		await create();
		ecash_service.getOperationsData.calls.reset();
		form_panel_service.open.and.returnValue({afterClosed: () => of(false)});
		component.onReceive();
		expect(ecash_service.getOperationsData).not.toHaveBeenCalled();

		form_panel_service.open.and.returnValue({afterClosed: () => of(true)});
		component.onReceive();
		expect(ecash_service.getOperationsData).toHaveBeenCalledTimes(1);
	});

	it('follows a send the panel was still reclaiming as it closed, reloading balances and activity once it ends', async () => {
		await create();
		const ended = new Subject<EcashOperation>();
		ecash_service.watchEnded.and.returnValue(ended);
		form_panel_service.open.and.returnValue({afterClosed: () => of({operation_id: 'op-9'})});
		component.onSend();
		expect(ecash_service.watchEnded).toHaveBeenCalledOnceWith('op-9');

		ecash_service.loadBalances.calls.reset();
		const sent = new EcashOperation({...operation, id: 'op-9', type: WalletOperationType.Send});
		ended.next(new EcashOperation({...sent, state: WalletOperationState.Reclaimed}));
		expect(ecash_service.loadBalances).toHaveBeenCalled();
	});

	it("follows a payment the panel left running, reloading once it ends, failed too, with the Orchard mint's reserves when it paid from there", async () => {
		await create();
		const ended = new Subject<EcashOperation>();
		ecash_service.watchEnded.and.returnValue(ended);
		form_panel_service.open.and.returnValue({afterClosed: () => of({operation_id: 'op-7'})});
		component.onSend();

		ecash_service.loadBalances.calls.reset();
		mint_service.loadMintReserves.calls.reset();
		const payment = new EcashOperation({...operation, id: 'op-7', type: WalletOperationType.Melt});
		ended.next(new EcashOperation({...payment, state: WalletOperationState.Failed}));
		expect(ecash_service.loadBalances).toHaveBeenCalled();
		expect(mint_service.loadMintReserves).toHaveBeenCalledTimes(1);
	});

	it('opens Receive on a token Pay to handed over', async () => {
		await create();
		form_panel_service.open.and.returnValue({afterClosed: () => of(undefined)});
		component.onSend();
		const [, {data}] = form_panel_service.open.calls.mostRecent().args;
		data.receive('cashuBexampletoken');
		const [, {data: receiving}] = form_panel_service.open.calls.mostRecent().args;
		expect(receiving.direction).toBe('receive');
		expect(receiving.token).toBe('cashuBexampletoken');
	});

	describe('receiving by Lightning', () => {
		const quote = new EcashMintQuote({
			id: 'quote-1',
			mint_id: 'mint-1',
			method: 'bolt11',
			unit: 'usd',
			request: 'lnbc1fake',
			amount: 500,
			amount_paid: 0,
			received: 0,
			payments: 0,
			final: false,
			latest: false,
			deposits: [],
			created_at: 0,
			updated_at: 0,
		});

		it("follows each quote the panel makes, open or closed, showing a paid one's unit and reloading balances and activity, not mints", async () => {
			await create();
			const watched = new Subject<EcashMintQuote>();
			ecash_service.watchMintQuote.and.returnValue(watched);
			form_panel_service.open.and.returnValue({afterClosed: () => of(undefined)});
			component.onReceive();
			const [, {data}] = form_panel_service.open.calls.mostRecent().args;
			data.quoted(quote);
			data.quoted(quote);
			expect(ecash_service.watchMintQuote).toHaveBeenCalledOnceWith('quote-1');

			ecash_service.loadMints.calls.reset();
			ecash_service.loadBalances.calls.reset();
			ecash_service.getOperationsData.calls.reset();
			watched.next(new EcashMintQuote({...quote, amount_paid: 500}));
			expect(ecash_service.getOperationsData).not.toHaveBeenCalled();
			watched.next(new EcashMintQuote({...quote, amount_paid: 500, received: 500}));
			expect(component.selected_unit()).toBe('usd');
			expect(ecash_service.loadBalances).toHaveBeenCalled();
			expect(ecash_service.getOperationsData).toHaveBeenCalledTimes(1);
			expect(ecash_service.loadMints).not.toHaveBeenCalled();
		});

		it('follows an offer from what it had already received, reloading for each payment after', async () => {
			await create();
			const watched = new Subject<EcashMintQuote>();
			ecash_service.watchMintQuote.and.returnValue(watched);
			form_panel_service.open.and.returnValue({afterClosed: () => of(undefined)});
			component.onReceive();
			const [, {data}] = form_panel_service.open.calls.mostRecent().args;
			const offer = new EcashMintQuote({...quote, id: 'offer-1', method: 'bolt12', amount: null, amount_paid: 1000, received: 1000});
			data.quoted(offer);

			ecash_service.getOperationsData.calls.reset();
			watched.next(offer);
			expect(ecash_service.getOperationsData).not.toHaveBeenCalled();
			watched.next(new EcashMintQuote({...offer, amount_paid: 3000, received: 3000}));
			expect(ecash_service.getOperationsData).toHaveBeenCalledTimes(1);
			watched.next(new EcashMintQuote({...offer, amount_paid: 5000, received: 5000}));
			expect(ecash_service.getOperationsData).toHaveBeenCalledTimes(2);
		});

		it("refreshes the Orchard mint's reserves when ecash is minted there, not for other mints", async () => {
			await create();
			const orchard = new Subject<EcashMintQuote>();
			const other = new Subject<EcashMintQuote>();
			ecash_service.watchMintQuote.and.callFake((id: string) => (id === 'quote-2' ? other : orchard));
			form_panel_service.open.and.returnValue({afterClosed: () => of(undefined)});
			component.onReceive();
			const [, {data}] = form_panel_service.open.calls.mostRecent().args;
			data.quoted(quote);
			data.quoted(new EcashMintQuote({...quote, id: 'quote-2', mint_id: 'mint-2'}));

			mint_service.clearSolvencyCache.calls.reset();
			mint_service.loadMintReserves.calls.reset();
			other.next(new EcashMintQuote({...quote, id: 'quote-2', mint_id: 'mint-2', amount_paid: 500, received: 500}));
			expect(mint_service.loadMintReserves).not.toHaveBeenCalled();
			orchard.next(new EcashMintQuote({...quote, amount_paid: 500, received: 500}));
			expect(mint_service.clearSolvencyCache).toHaveBeenCalled();
			expect(mint_service.loadMintReserves).toHaveBeenCalledTimes(1);
		});
	});

	it('opens a token send from activity on its token, and nothing yet for other rows', async () => {
		await create();
		form_panel_service.open.and.returnValue({afterClosed: () => of(false)});
		form_panel_service.open.calls.reset();
		const sent = new EcashOperation({...operation, type: WalletOperationType.Send, state: WalletOperationState.Pending});
		component.onOpenOperation(sent);
		const [panel, {data}] = form_panel_service.open.calls.mostRecent().args;
		expect(panel).toBe(EcashSubsectionWalletSendReceiveComponent);
		expect(data.direction).toBe('send');
		expect(data.sent).toBe(sent);

		form_panel_service.open.calls.reset();
		component.onOpenOperation(new EcashOperation({...sent, state: WalletOperationState.Failed}));
		component.onOpenOperation(new EcashOperation({...sent, method: 'bolt11', state: WalletOperationState.Finalized}));
		component.onOpenOperation(operation);
		expect(form_panel_service.open).not.toHaveBeenCalled();
	});

	it('follows an operation still executing in the activity once, reloading balances and activity but not mints when a send settles', async () => {
		const executing = new EcashOperation({...operation, type: WalletOperationType.Send, state: WalletOperationState.Executing});
		const settled = new Subject<EcashOperation>();
		ecash_service.getOperationsData.and.returnValue(of({operations: [executing], count: 1}));
		ecash_service.watchSettled.calls.reset();
		ecash_service.watchSettled.and.returnValue(settled);
		await create();
		expect(ecash_service.watchSettled).toHaveBeenCalledOnceWith('op-1');

		ecash_service.loadBalances.calls.reset();
		ecash_service.loadMints.calls.reset();
		ecash_service.getOperationsData.calls.reset();
		settled.next(new EcashOperation({...executing, state: WalletOperationState.Pending}));
		expect(ecash_service.loadBalances).toHaveBeenCalled();
		expect(ecash_service.getOperationsData).toHaveBeenCalled();
		expect(ecash_service.loadMints).not.toHaveBeenCalled();
		expect(ecash_service.watchSettled).toHaveBeenCalledTimes(1);
	});

	it('follows a payment already waiting on blocks in the activity until it ends, reloading balances and activity then', async () => {
		const pending = new EcashOperation({...operation, type: WalletOperationType.Melt, state: WalletOperationState.Pending});
		const ended = new Subject<EcashOperation>();
		ecash_service.getOperationsData.and.returnValue(of({operations: [pending], count: 1}));
		ecash_service.watchEnded.and.returnValue(ended);
		await create();
		expect(ecash_service.watchEnded).toHaveBeenCalledOnceWith('op-1');

		ecash_service.loadBalances.calls.reset();
		ecash_service.getOperationsData.calls.reset();
		ended.next(new EcashOperation({...pending, state: WalletOperationState.Finalized}));
		expect(ecash_service.loadBalances).toHaveBeenCalled();
		expect(ecash_service.getOperationsData).toHaveBeenCalled();
	});

	it('follows an operation again once its earlier watch finished, so a reclaim the panel left running still reloads', async () => {
		const executing = new EcashOperation({...operation, type: WalletOperationType.Send, state: WalletOperationState.Executing});
		const settled = new Subject<EcashOperation>();
		ecash_service.getOperationsData.and.returnValue(of({operations: [executing], count: 1}));
		ecash_service.watchSettled.calls.reset();
		ecash_service.watchSettled.and.returnValue(settled);
		await create();
		ecash_service.getOperationsData.and.returnValue(of({operations: [], count: 0}));
		settled.next(new EcashOperation({...executing, state: WalletOperationState.Pending}));
		settled.complete();

		ecash_service.watchEnded.and.returnValue(new Subject<EcashOperation>());
		form_panel_service.open.and.returnValue({afterClosed: () => of({operation_id: 'op-1'})});
		component.onSend();
		expect(ecash_service.watchEnded).toHaveBeenCalledOnceWith('op-1');
	});

	it('opens the add-mint panel with the wallet mints, refreshing mints and checking only the added mint once one is added', async () => {
		await create();
		ecash_service.loadMints.calls.reset();
		ecash_service.loadMintStatuses.calls.reset();
		form_panel_service.open.and.returnValue({afterClosed: () => of(undefined)});
		component.onAddMint();
		const [panel, {data}] = form_panel_service.open.calls.mostRecent().args;
		expect(panel).toBe(EcashSubsectionWalletMintAddComponent);
		expect(data.mints()).toEqual(mints);
		expect(ecash_service.loadMints).not.toHaveBeenCalled();

		const status = (mint_id: string) => new EcashMintStatus({mint_id, online: true, latency_ms: 5, error: null, checked_at: 0});
		component.mint_statuses.set([status('mint-0')]);
		ecash_service.loadMintStatuses.and.returnValue(of([status('mint-1')]));
		form_panel_service.open.and.returnValue({afterClosed: () => of(mints[0])});
		component.onAddMint();
		expect(ecash_service.clearMintsCache).toHaveBeenCalled();
		expect(ecash_service.loadMints).toHaveBeenCalled();
		expect(ecash_service.loadMintStatuses).toHaveBeenCalledOnceWith('mint-1');
		expect(component.mint_statuses().map((item) => item.mint_id)).toEqual(['mint-0', 'mint-1']);
	});

	it("opens a mint's panel on the page's live data, reloading what a refresh there changed", async () => {
		await create();
		form_panel_service.open.and.returnValue({afterClosed: () => of(undefined)});
		component.onViewMint(mints[0]);
		const [panel, {data}] = form_panel_service.open.calls.mostRecent().args;
		expect(panel).toBe(EcashSubsectionWalletMintViewComponent);
		expect(data.mint()).toBe(mints[0]);
		expect(data.balances()).toEqual(balances);
		expect(data.checked_at()).toBeNull();

		ecash_service.loadMints.calls.reset();
		ecash_service.loadBalances.calls.reset();
		ecash_service.getOperationsData.calls.reset();
		mint_service.loadMintReserves.calls.reset();
		mint_service.clearSolvencyCache.calls.reset();
		const status = new EcashMintStatus({mint_id: 'mint-1', online: true, latency_ms: 5, error: null, checked_at: 42});
		data.refreshed(status);
		expect(component.mint_statuses()).toEqual([status]);
		expect(data.status().text).toBe('Online · 5 ms');
		expect(data.checked_at()).toBe(42);
		expect(ecash_service.loadMints).toHaveBeenCalled();
		expect(ecash_service.loadBalances).toHaveBeenCalled();
		expect(ecash_service.getOperationsData).toHaveBeenCalled();
		expect(mint_service.clearSolvencyCache).toHaveBeenCalled();
		expect(mint_service.loadMintReserves).toHaveBeenCalledTimes(1);
	});

	it('only takes the status of a mint that stayed unreachable, since nothing could settle', async () => {
		await create();
		form_panel_service.open.and.returnValue({afterClosed: () => of(undefined)});
		component.onViewMint(mints[0]);
		const [, {data}] = form_panel_service.open.calls.mostRecent().args;
		ecash_service.loadMints.calls.reset();
		ecash_service.loadBalances.calls.reset();
		const status = new EcashMintStatus({mint_id: 'mint-1', online: false, latency_ms: null, error: 'socket hang up', checked_at: 42});
		data.refreshed(status);
		expect(data.status().text).toBe('Unreachable');
		expect(ecash_service.loadMints).not.toHaveBeenCalled();
		expect(ecash_service.loadBalances).not.toHaveBeenCalled();
	});

	it('reloads the mints once a mint is removed', async () => {
		await create();
		ecash_service.loadMints.calls.reset();
		form_panel_service.open.and.returnValue({afterClosed: () => of(true)});
		component.onViewMint(mints[0]);
		expect(ecash_service.clearMintsCache).toHaveBeenCalled();
		expect(ecash_service.loadMints).toHaveBeenCalled();
	});

	it('reminds to back up only once the wallet holds ecash it never backed up', async () => {
		await create();
		expect(component.backup_due()).toBeTrue();
		component.balances.set([new EcashBalance({mint_id: 'mint-1', unit: 'sat', balance: 0})]);
		expect(component.backup_due()).toBeFalse();
		component.balances.set(balances);
		component.seed.set(new EcashSeed({created_at: 1, backed_up_at: 2}));
		expect(component.backup_due()).toBeFalse();
	});

	it('opens the backup panel with the seed and mints, and drops the reminder once backed up', async () => {
		await create();
		form_panel_service.open.and.returnValue({afterClosed: () => of(undefined)});
		component.onBackup();
		const [panel, {data}] = form_panel_service.open.calls.mostRecent().args;
		expect(panel).toBe(EcashGeneralBackupComponent);
		expect(data).toEqual({seed: component.seed(), mints});
		expect(component.backup_due()).toBeTrue();

		form_panel_service.open.and.returnValue({afterClosed: () => of(new EcashSeed({created_at: 1, backed_up_at: 2}))});
		component.onBackup();
		expect(component.seed()?.backed_up_at).toBe(2);
		expect(component.backup_due()).toBeFalse();
	});

	it('opens what a linking page asked for in its unit once the mints and balances are in, dropping it from history', async () => {
		form_panel_service.open.calls.reset();
		form_panel_service.open.and.returnValue({afterClosed: () => of(undefined)});
		ecash_service.loadBalances.and.returnValue(of([...balances, new EcashBalance({mint_id: 'mint-1', unit: 'usd', balance: 500})]));
		ecash_service.loadSeed.and.returnValue(new Subject<EcashSeed | null>());
		await create({open: 'receive', unit: 'usd'});
		const location = TestBed.inject(Location);
		expect(location.replaceState).toHaveBeenCalledWith(location.path(true), '', {navigationId: 2});
		expect(component.page_unit()).toBe('usd');
		expect(form_panel_service.open).toHaveBeenCalledTimes(1);
		const [panel, {data}] = form_panel_service.open.calls.mostRecent().args;
		expect(panel).toBe(EcashSubsectionWalletSendReceiveComponent);
		expect([data.direction, data.unit]).toEqual(['receive', 'usd']);

		fixture.detectChanges();
		expect(form_panel_service.open).toHaveBeenCalledTimes(1);
	});

	it('waits for the seed before opening the backup a linking page asked for', async () => {
		const seed = new Subject<EcashSeed | null>();
		ecash_service.loadSeed.and.returnValue(seed);
		form_panel_service.open.calls.reset();
		form_panel_service.open.and.returnValue({afterClosed: () => of(undefined)});
		await create({open: 'backup', unit: 'sat'});
		expect(form_panel_service.open).not.toHaveBeenCalled();

		seed.next(new EcashSeed({created_at: 1, backed_up_at: null}));
		fixture.detectChanges();
		expect(form_panel_service.open.calls.mostRecent().args[0]).toBe(EcashGeneralBackupComponent);
	});

	it('opens the issue panel in the unit the balance card has selected', async () => {
		role = UserRole.Admin;
		await create();
		form_panel_service.open.and.returnValue({afterClosed: () => of(undefined)});

		component.balances.set([...balances, new EcashBalance({mint_id: 'mint-1', unit: 'usd', balance: 500})]);
		component.onSelectUnit('usd');
		component.onIssue();
		expect(form_panel_service.open.calls.mostRecent().args[1].data.unit).toBe('usd');
	});

	it('shows the first unit held until another is picked, and falls back once the picked one is spent', async () => {
		await create();
		component.balances.set([new EcashBalance({mint_id: 'mint-1', unit: 'usd', balance: 500}), ...balances]);
		expect(component.page_unit()).toBe('sat');
		component.onSelectUnit('usd');
		expect(component.page_unit()).toBe('usd');
		component.balances.set(balances);
		expect(component.page_unit()).toBe('sat');
	});

	it('skips the oracle price while the oracle is disabled', async () => {
		await create();
		expect(bitcoin_service.loadBitcoinOraclePrice).not.toHaveBeenCalled();
	});

	it('loads the oracle price when the oracle is enabled', async () => {
		oracle_enabled = true;
		await create();
		expect(component.bitcoin_oracle_price()).toEqual(price);
	});
});
