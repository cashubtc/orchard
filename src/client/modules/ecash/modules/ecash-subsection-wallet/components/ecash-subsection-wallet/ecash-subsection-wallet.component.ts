/* Core Dependencies */
import {
	ChangeDetectionStrategy,
	Component,
	DestroyRef,
	Injector,
	OnDestroy,
	OnInit,
	Signal,
	afterNextRender,
	computed,
	effect,
	inject,
	signal,
	untracked,
} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {Location} from '@angular/common';
import {Router} from '@angular/router';
import {BreakpointObserver, Breakpoints} from '@angular/cdk/layout';
/* Vendor Dependencies */
import {Observable, Subscription, distinctUntilKeyChanged, skip, startWith} from 'rxjs';
/* Application Dependencies */
import {SettingAppService} from '@client/modules/settings/services/setting-app/setting-app.service';
import {BitcoinService} from '@client/modules/bitcoin/services/bitcoin/bitcoin.service';
import {BitcoinOraclePrice} from '@client/modules/bitcoin/classes/bitcoin-oracle-price.class';
import {CrewService} from '@client/modules/crew/services/crew/crew.service';
import {DeviceType} from '@client/modules/layout/types/device.types';
import {deviceTypeFromBreakpoints} from '@client/modules/layout/helpers/device.helpers';
import {FormPanelService} from '@client/modules/form/services/form-panel';
import {MintService} from '@client/modules/mint/services/mint/mint.service';
import {MintReserves} from '@client/modules/mint/classes/mint-reserves.class';
/* Native Dependencies */
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashMintStatus} from '@client/modules/ecash/classes/ecash-mint-status.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
import {EcashMintQuote} from '@client/modules/ecash/classes/ecash-mint-quote.class';
import {EcashSeed} from '@client/modules/ecash/classes/ecash-seed.class';
import {
	findEcashOrchardMint,
	getEcashPageUnit,
	isEcashBackupDue,
} from '@client/modules/ecash/modules/ecash-general/helpers/ecash-general.helpers';
import {EcashGeneralBackupComponent} from '@client/modules/ecash/modules/ecash-general/components/ecash-general-backup/ecash-general-backup.component';
import {
	EcashBackupPanelData,
	EcashDirection,
	EcashWalletIntent,
} from '@client/modules/ecash/modules/ecash-general/types/ecash-general.types';
import {EcashSubsectionWalletIssueComponent} from '@client/modules/ecash/modules/ecash-subsection-wallet/components/ecash-subsection-wallet-issue/ecash-subsection-wallet-issue.component';
import {EcashSubsectionWalletMintAddComponent} from '@client/modules/ecash/modules/ecash-subsection-wallet/components/ecash-subsection-wallet-mint-add/ecash-subsection-wallet-mint-add.component';
import {EcashSubsectionWalletMintViewComponent} from '@client/modules/ecash/modules/ecash-subsection-wallet/components/ecash-subsection-wallet-mint-view/ecash-subsection-wallet-mint-view.component';
import {EcashSubsectionWalletSendReceiveComponent} from '@client/modules/ecash/modules/ecash-subsection-wallet/components/ecash-subsection-wallet-send-receive/ecash-subsection-wallet-send-receive.component';
import {
	getMintStatusPill,
	isEcashOperationSettled,
} from '@client/modules/ecash/modules/ecash-subsection-wallet/helpers/ecash-subsection-wallet.helpers';
import {
	EcashIssuePanelData,
	EcashMintAddPanelData,
	EcashMintStatusPill,
	EcashMintViewPanelData,
	EcashSendReceivePanelData,
	EcashSendReceivePanelResult,
} from '@client/modules/ecash/modules/ecash-subsection-wallet/types/ecash-subsection-wallet.types';
/* Shared Dependencies */
import {WalletOperationState, WalletOperationType} from '@shared/generated.types';

const ACTIVITY_RECENT_COUNT = 8;

@Component({
	selector: 'orc-ecash-subsection-wallet',
	standalone: false,
	templateUrl: './ecash-subsection-wallet.component.html',
	styleUrl: './ecash-subsection-wallet.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashSubsectionWalletComponent implements OnInit, OnDestroy {
	private readonly ecashService = inject(EcashService);
	private readonly bitcoinService = inject(BitcoinService);
	private readonly settingAppService = inject(SettingAppService);
	private readonly crewService = inject(CrewService);
	private readonly mintService = inject(MintService);
	private readonly formPanelService = inject(FormPanelService);
	private readonly breakpointObserver = inject(BreakpointObserver);
	private readonly router = inject(Router);
	private readonly location = inject(Location);
	private readonly destroyRef = inject(DestroyRef);
	private readonly injector = inject(Injector);

	public readonly bitcoin_oracle_enabled: boolean = this.settingAppService.getSetting('bitcoin_oracle').value;

	public readonly balances = signal<EcashBalance[]>([]);
	public readonly mints = signal<EcashMint[]>([]);
	public readonly mint_statuses = signal<EcashMintStatus[]>([]);
	public readonly mint_reserves = signal<MintReserves | null>(null);
	public readonly operations = signal<EcashOperation[]>([]);
	public readonly seed = signal<EcashSeed | null>(null);
	public readonly selected_unit = signal<string | null>(null);
	public readonly bitcoin_oracle_price = signal<BitcoinOraclePrice | null>(null);
	public readonly is_admin = signal<boolean>(false);
	public readonly device_type = signal<DeviceType>('desktop');
	public readonly loading_balances = signal<boolean>(true);
	public readonly loading_mints = signal<boolean>(true);
	public readonly loading_mint_statuses = signal<boolean>(true);
	public readonly loading_operations = signal<boolean>(true);
	public readonly loading_seed = signal<boolean>(true);

	/** Ecash is only issued from the Orchard mint, by an admin */
	public readonly orchard_mint = computed(() => findEcashOrchardMint(this.mints()));
	public readonly can_issue = computed(() => this.is_admin() && this.orchard_mint() !== null);

	public readonly issue_blocked = computed(() => this.orchard_mint()?.issue_blocked ?? null);
	public readonly can_send = computed(() => !this.loading_mints() && !this.loading_balances());

	/** The unit the balance card shows, which the panels open in */
	public readonly page_unit = computed(() => getEcashPageUnit(this.balances(), this.selected_unit()));

	/** The wallet holds ecash and its recovery words were never written down */
	public readonly backup_due = computed(() => !this.loading_seed() && isEcashBackupDue(this.seed(), this.balances()));

	/** Ids of operations and quotes already followed, so each is watched once */
	private readonly following = new Set<string>();

	private subscriptions: Subscription = new Subscription();

	/** Arrives on what a linking page asked for: its unit at once, its panel once what the panel reads is in (the backup also needs the seed) */
	constructor() {
		const intent = this.takeIntent();
		if (!intent) return;
		this.selected_unit.set(intent.unit);
		const opener = effect(() => {
			if (!this.can_send() || (intent.open === 'backup' && this.loading_seed())) return;
			opener.destroy();
			// The section registers its panel host once rendered, which is after this page's first check
			untracked(() => afterNextRender(() => this.openIntent(intent.open), {injector: this.injector}));
		});
	}

	ngOnInit(): void {
		this.subscriptions.add(this.getUserSubscription());
		this.subscriptions.add(this.getBreakpointSubscription());
		this.loadBalances();
		this.loadMints();
		this.loadMintStatuses();
		this.loadOperations();
		this.loadSeed();
		if (this.bitcoin_oracle_enabled) this.loadBitcoinOraclePrice();
	}

	/* *******************************************************
		Subscriptions
	******************************************************** */

	/** Tracks whether the current user is an admin */
	private getUserSubscription(): Subscription {
		return this.crewService.user$.subscribe((user) => this.is_admin.set(user?.is_admin ?? false));
	}

	/** Observes viewport breakpoints and updates the device type */
	private getBreakpointSubscription(): Subscription {
		return this.breakpointObserver
			.observe([Breakpoints.XSmall, Breakpoints.Small, Breakpoints.Medium])
			.subscribe((result) => this.device_type.set(deviceTypeFromBreakpoints(result)));
	}

	/* *******************************************************
		Data
	******************************************************** */

	/** The wallet balance per mint and unit */
	private loadBalances(): void {
		this.ecashService
			.loadBalances()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (balances) => {
					this.balances.set(balances);
					this.loading_balances.set(false);
				},
				error: (error) => {
					console.error(error);
					this.loading_balances.set(false);
				},
			});
	}

	/** The mints in the wallet */
	private loadMints(): void {
		this.ecashService
			.loadMints()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (mints) => {
					this.mints.set(mints);
					this.loading_mints.set(false);
					if (this.orchard_mint()) this.loadMintReserves();
				},
				error: (error) => {
					console.error(error);
					this.loading_mints.set(false);
				},
			});
	}

	/** Probes every mint, or just one and merges it in; a mint with no status yet shows as checking until this lands */
	private loadMintStatuses(mint_id: string | null = null): void {
		this.loading_mint_statuses.set(true);
		this.ecashService
			.loadMintStatuses(mint_id)
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (statuses) => {
					this.setMintStatuses(statuses, mint_id);
					this.loading_mint_statuses.set(false);
				},
				error: (error) => {
					console.error(error);
					this.loading_mint_statuses.set(false);
				},
			});
	}

	/** Takes fresh statuses: every mint's, or one mint's merged in */
	private setMintStatuses(statuses: EcashMintStatus[], mint_id: string | null): void {
		this.mint_statuses.update((current) =>
			mint_id === null ? statuses : [...current.filter((status) => status.mint_id !== mint_id), ...statuses],
		);
	}

	/** The latest operations, for the activity summary */
	private loadOperations(): void {
		this.ecashService
			.getOperationsData({page: 0, page_size: ACTIVITY_RECENT_COUNT})
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: ({operations}) => {
					this.operations.set(operations);
					this.loading_operations.set(false);
					this.followExecuting(operations);
				},
				error: (error) => {
					console.error(error);
					this.loading_operations.set(false);
				},
			});
	}

	/** Watches each operation still moving, even one a closed panel started: a payment until it ends, as it can wait on blocks, anything else executing until it settles; either reloads what it changed */
	private followExecuting(operations: EcashOperation[]): void {
		for (const operation of operations) {
			const paying = operation.type === WalletOperationType.Melt && !operation.ended;
			if (!paying && operation.state !== WalletOperationState.Executing) continue;
			this.follow(
				operation.id,
				() => (paying ? this.ecashService.watchEnded(operation.id) : this.ecashService.watchSettled(operation.id)),
				(moved) => this.onEcashMoved(moved),
			);
		}
	}

	/** Watches something left running once per id, acting on each emission until it ends; a finished or lost watch can be followed again */
	private follow<T>(id: string, done: () => Observable<T>, then: (item: T) => void): void {
		if (this.following.has(id)) return;
		this.following.add(id);
		done()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: then,
				error: () => this.following.delete(id),
				complete: () => this.following.delete(id),
			});
	}

	/** Whether the wallet's recovery words were backed up; without it the reminder stays hidden */
	private loadSeed(): void {
		this.ecashService
			.loadSeed()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (seed) => {
					this.seed.set(seed);
					this.loading_seed.set(false);
				},
				error: (error) => {
					console.error(error);
					this.loading_seed.set(false);
				},
			});
	}

	/** The Orchard mint's balance sheet; its card shows no solvency if this fails */
	private loadMintReserves(): void {
		this.mintService
			.loadMintReserves()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (reserves) => this.mint_reserves.set(reserves),
				error: (error) => console.error(error),
			});
	}

	/** The latest oracle price, for the USD conversions */
	private loadBitcoinOraclePrice(): void {
		this.bitcoinService
			.loadBitcoinOraclePrice()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe((price) => this.bitcoin_oracle_price.set(price));
	}

	/* *******************************************************
		Actions Up
	******************************************************** */

	/** Shows the picked unit's balance, and opens forms in it */
	public onSelectUnit(unit: string): void {
		this.selected_unit.set(unit);
	}

	/** Opens what a page linking here asked for, as if picked on this page */
	private openIntent(open: EcashWalletIntent['open']): void {
		if (open === 'issue') return this.onIssue();
		if (open === 'backup') return this.onBackup();
		this.openSendReceive(open);
	}

	/** The hand-off a linking page left in this page's history entry, taken out of it so a reload or Back doesn't open its panel again; read from history since a child route can activate after its navigation ends */
	private takeIntent(): EcashWalletIntent | null {
		const {ecash, ...state} = (this.location.getState() ?? {}) as {ecash?: EcashWalletIntent};
		if (!ecash) return null;
		this.location.replaceState(this.location.path(true), '', state);
		return ecash;
	}

	/** Opens the issue panel in the selected unit; an issued operation switches the balance to its unit and refreshes what it changed, activity included */
	public onIssue(): void {
		const mint = this.orchard_mint();
		if (!mint) return;
		const data: EcashIssuePanelData = {
			mint,
			reserves: this.mint_reserves,
			status: this.mintStatusPill(mint.id),
			balances: this.mintBalances(mint.id),
			unit: this.page_unit(),
		};
		this.formPanelService
			.open<EcashIssuePanelData, EcashOperation>(EcashSubsectionWalletIssueComponent, {data})
			.afterClosed()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe((operation) => {
				if (!operation) return;
				this.selected_unit.set(operation.unit.toLowerCase());
				this.mintService.clearSolvencyCache();
				this.ecashService.clearBalancesCache();
				this.loadBalances();
				this.loadMintReserves();
				this.loadOperations();
			});
	}

	/** Opens the send panel on the unit the page shows */
	public onSend(): void {
		this.openSendReceive('send');
	}

	/** Opens the receive panel, on a token when Pay to handed one over */
	public onReceive(token: string | null = null): void {
		this.openSendReceive('receive', null, token);
	}

	/** Opens a token send from activity on its token, once it's out waiting to be claimed or settled; other rows open nothing yet */
	public onOpenOperation(operation: EcashOperation): void {
		const token_send = operation.type === WalletOperationType.Send && operation.method === null;
		const out = operation.state === WalletOperationState.Pending || isEcashOperationSettled(operation.state);
		if (token_send && out) this.openSendReceive('send', operation);
	}

	/** Opens the send or receive panel, which reads the mints and balances live; closed while a send or receive still runs, the activity reloads and follows it */
	private openSendReceive(direction: EcashDirection, sent: EcashOperation | null = null, token: string | null = null): void {
		const data: EcashSendReceivePanelData = {
			direction,
			mints: this.mints,
			balances: this.balances,
			unit: this.page_unit(),
			sent,
			token,
			changed: (operation) => this.onEcashMoved(operation),
			quoted: (quote) => this.followMintQuote(quote),
			failed: () => this.reloadEcash(),
			receive: (pasted) => this.onReceive(pasted ?? null),
			issue: this.can_issue() && this.issue_blocked() === null ? () => this.onIssue() : null,
			add_url: this.is_admin() ? () => this.onAddMintUrl() : null,
		};
		this.formPanelService
			.open<EcashSendReceivePanelData, EcashSendReceivePanelResult>(EcashSubsectionWalletSendReceiveComponent, {data})
			.afterClosed()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe((running) => {
				if (!running) return;
				this.loadOperations();
				if (typeof running === 'object') this.followOperation(running.operation_id);
			});
	}

	/** Watches each quote the panel shows, open or closed, reloading each time more of its ecash lands; the watch ends once it takes no more payments */
	private followMintQuote(quote: EcashMintQuote): void {
		this.follow(
			quote.id,
			() => this.ecashService.watchMintQuote(quote.id).pipe(startWith(quote), distinctUntilKeyChanged('received'), skip(1)),
			(landed) => this.onQuotePaid(landed),
		);
	}

	/** Shows the paid quote's unit and reloads the balances and activity its ecash changed, and the Orchard mint's reserves when it was minted there */
	private onQuotePaid(quote: EcashMintQuote): void {
		this.selected_unit.set(quote.unit.toLowerCase());
		this.reloadEcash();
		if (quote.mint_id === this.orchard_mint()?.id) this.reloadMintReserves();
	}

	/** Reloads the Orchard mint's balance sheet, after ecash minted or melted there changed its liabilities */
	private reloadMintReserves(): void {
		this.mintService.clearSolvencyCache();
		this.loadMintReserves();
	}

	/** Watches what a closed panel was still finishing, a reclaim or a payment, reloading once it settles or fails */
	private followOperation(operation_id: string): void {
		this.follow(
			operation_id,
			() => this.ecashService.watchEnded(operation_id),
			(operation) => this.onEcashMoved(operation),
		);
	}

	/** Shows the moved ecash's unit and reloads what it changed: balances and activity, the Orchard mint's reserves after paying from it, and for a receive the mints with that mint's status, as it may add a mint or a URL */
	private onEcashMoved(operation: EcashOperation): void {
		this.selected_unit.set(operation.unit.toLowerCase());
		this.reloadEcash();
		if (operation.type === WalletOperationType.Melt && operation.mint_id === this.orchard_mint()?.id) this.reloadMintReserves();
		if (operation.type !== WalletOperationType.Receive) return;
		this.ecashService.clearMintsCache();
		this.loadMints();
		this.loadMintStatuses(operation.mint_id);
	}

	/** Reloads the balances and activity, after ecash moved or a send failed and may have left them stale */
	private reloadEcash(): void {
		this.ecashService.clearBalancesCache();
		this.loadBalances();
		this.loadOperations();
	}

	/** Closes the panel for Mint info, where the Orchard mint's public URL is added */
	private onAddMintUrl(): void {
		this.formPanelService.close();
		this.router.navigate(['/mint', 'info']);
	}

	/** Opens the add-mint panel; an added mint refreshes the mints and their statuses */
	public onAddMint(): void {
		const data: EcashMintAddPanelData = {mints: this.mints};
		this.formPanelService
			.open<EcashMintAddPanelData, EcashMint>(EcashSubsectionWalletMintAddComponent, {data})
			.afterClosed()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe((mint) => {
				if (!mint) return;
				this.ecashService.clearMintsCache();
				this.loadMints();
				this.loadMintStatuses(mint.id);
			});
	}

	/** Opens a wallet mint's panel, which reads the page live; a removed mint leaves the list */
	public onViewMint(mint: EcashMint): void {
		const data: EcashMintViewPanelData = {
			mint: computed(() => this.mints().find((item) => item.id === mint.id) ?? mint),
			status: this.mintStatusPill(mint.id),
			checked_at: computed(() => this.mint_statuses().find((status) => status.mint_id === mint.id)?.checked_at ?? null),
			balances: this.mintBalances(mint.id),
			refreshed: (status) => this.onMintRefreshed(status),
		};
		this.formPanelService
			.open<EcashMintViewPanelData, boolean>(EcashSubsectionWalletMintViewComponent, {data})
			.afterClosed()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe((removed) => {
				if (!removed) return;
				this.ecashService.clearMintsCache();
				this.loadMints();
			});
	}

	/** Takes a refreshed mint's status, then reloads what settling its operations may have changed; an unreachable mint settled nothing, and the mints bring the Orchard mint's reserves */
	private onMintRefreshed(status: EcashMintStatus): void {
		this.setMintStatuses([status], status.mint_id);
		if (!status.online) return;
		if (this.orchard_mint()?.id === status.mint_id) this.mintService.clearSolvencyCache();
		this.ecashService.clearMintsCache();
		this.ecashService.clearBalancesCache();
		this.loadMints();
		this.loadBalances();
		this.loadOperations();
	}

	/** A wallet mint's status pill, live */
	private mintStatusPill(mint_id: string): Signal<EcashMintStatusPill> {
		return computed(() => getMintStatusPill(this.mint_statuses(), mint_id, this.loading_mint_statuses()));
	}

	/** A wallet mint's balances, live */
	private mintBalances(mint_id: string): Signal<EcashBalance[]> {
		return computed(() => this.balances().filter((balance) => balance.mint_id === mint_id));
	}

	/** Opens the backup panel; a confirmed backup hides the reminder */
	public onBackup(): void {
		const data: EcashBackupPanelData = {seed: this.seed(), mints: this.mints()};
		this.formPanelService
			.open<EcashBackupPanelData, EcashSeed>(EcashGeneralBackupComponent, {data})
			.afterClosed()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe((seed) => {
				if (seed) this.seed.set(seed);
			});
	}

	/* *******************************************************
		Destroy
	******************************************************** */

	ngOnDestroy(): void {
		this.subscriptions.unsubscribe();
	}
}
