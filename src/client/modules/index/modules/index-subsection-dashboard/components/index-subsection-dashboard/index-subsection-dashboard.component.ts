/* Core Dependencies */
import {
	ChangeDetectionStrategy,
	Component,
	OnInit,
	ChangeDetectorRef,
	OnDestroy,
	WritableSignal,
	signal,
	computed,
	inject,
} from '@angular/core';
import {Router} from '@angular/router';
import {FormGroup, FormControl} from '@angular/forms';
import {BreakpointObserver, Breakpoints} from '@angular/cdk/layout';
/* Vendor Dependencies */
import {tap, catchError, finalize, EMPTY, forkJoin, Observable, Subscription, firstValueFrom, timer, switchMap} from 'rxjs';
/* Application Dependencies */
import {ConfigService} from '@client/modules/config/services/config.service';
import {followService} from '@client/modules/config/helpers/service.helpers';
import {SettingAppService} from '@client/modules/settings/services/setting-app/setting-app.service';
import {SettingDeviceService} from '@client/modules/settings/services/setting-device/setting-device.service';
import {BitcoinService} from '@client/modules/bitcoin/services/bitcoin/bitcoin.service';
import {LightningService} from '@client/modules/lightning/services/lightning/lightning.service';
import {TaprootAssetsService} from '@client/modules/tapass/services/taproot-assets.service';
import {MintService} from '@client/modules/mint/services/mint/mint.service';
import {PublicService} from '@client/modules/public/services/image/public.service';
import {BitcoinBlockchainInfo} from '@client/modules/bitcoin/classes/bitcoin-blockchain-info.class';
import {BitcoinNetworkInfo} from '@client/modules/bitcoin/classes/bitcoin-network-info.class';
import {BitcoinBlockCount} from '@client/modules/bitcoin/classes/bitcoin-blockcount.class';
import {BitcoinBlock} from '@client/modules/bitcoin/classes/bitcoin-block.class';
import {BitcoinMempoolInfo} from '@client/modules/bitcoin/classes/bitcoin-mempool-info.class';
import {BitcoinBlockTemplate} from '@client/modules/bitcoin/classes/bitcoin-block-template.class';
import {BitcoinTransactionFeeEstimate} from '@client/modules/bitcoin/classes/bitcoin-transaction-fee-estimate.class';
import {BitcoinOraclePrice} from '@client/modules/bitcoin/classes/bitcoin-oracle-price.class';
import {LightningInfo} from '@client/modules/lightning/classes/lightning-info.class';
import {LightningAccount} from '@client/modules/lightning/classes/lightning-account.class';
import {LightningChannel, LightningClosedChannel} from '@client/modules/lightning/classes/lightning-channel.class';
import {TaprootAssetInfo} from '@client/modules/tapass/classes/taproot-asset-info.class';
import {TaprootAssets} from '@client/modules/tapass/classes/taproot-assets.class';
import {MintInfo} from '@client/modules/mint/classes/mint-info.class';
import {MintBalance} from '@client/modules/mint/classes/mint-balance.class';
import {MintKeyset} from '@client/modules/mint/classes/mint-keyset.class';
import {MintReserves} from '@client/modules/mint/classes/mint-reserves.class';
import {MintActivitySummary} from '@client/modules/mint/classes/mint-activity-summary.class';
import {OrchardError} from '@client/modules/error/types/error.types';
import {DeviceType} from '@client/modules/layout/types/device.types';
import {PublicPort} from '@client/modules/public/classes/public-port.class';
import {PublicUrl} from '@client/modules/public/classes/public-url.class';
import {EventService} from '@client/modules/event/services/event/event.service';
import {EventData} from '@client/modules/event/classes/event-data.class';
import {getRequestErrorMessage} from '@client/modules/error/helpers/error.helpers';
import {CrewService} from '@client/modules/crew/services/crew/crew.service';
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashSeed} from '@client/modules/ecash/classes/ecash-seed.class';
import {EcashWalletIntent} from '@client/modules/ecash/modules/ecash-general/types/ecash-general.types';
/* Shared Dependencies */
import {MintActivityPeriod, MintReserveSource, SettingKey} from '@shared/generated.types';

@Component({
	selector: 'orc-index-subsection-dashboard',
	standalone: false,
	templateUrl: './index-subsection-dashboard.component.html',
	styleUrl: './index-subsection-dashboard.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IndexSubsectionDashboardComponent implements OnInit, OnDestroy {
	private readonly eventService = inject(EventService);
	private readonly ecashService = inject(EcashService);
	private readonly crewService = inject(CrewService);

	public enabled_bitcoin_oracle: boolean;
	public version: string;
	public device_type = signal<DeviceType>('desktop');
	public bitcoin_oracle_price = signal<BitcoinOraclePrice | null>(null);

	public loading_mint_icon: boolean = true;
	public loading_mint_reserves: boolean = true;
	public loading_mint_activity = signal<boolean>(true);

	public errors_bitcoin: OrchardError[] = [];
	public errors_lightning: OrchardError[] = [];
	public errors_taproot_assets: OrchardError[] = [];
	public errors_mint: OrchardError[] = [];
	public errors_mint_reserves: OrchardError[] = [];
	public error_mint_activity = signal<boolean>(false);

	public bitcoin_blockchain_info!: BitcoinBlockchainInfo | null;
	public bitcoin_network_info!: BitcoinNetworkInfo | null;
	public bitcoin_blockcount!: BitcoinBlockCount | null;
	public bitcoin_block!: BitcoinBlock | null;
	public bitcoin_mempool_info!: BitcoinMempoolInfo | null;
	public bitcoin_block_template!: BitcoinBlockTemplate | null;
	public bitcoin_txfee_estimate!: BitcoinTransactionFeeEstimate | null;
	public bitcoin_connections = signal<PublicPort[]>([]);
	public lightning_info!: LightningInfo | null;
	public lightning_accounts!: LightningAccount[] | null;
	public lightning_channels!: LightningChannel[] | null;
	public lightning_closed_channels!: LightningClosedChannel[] | null;
	public lightning_connections = signal<PublicPort[]>([]);
	public taproot_assets_info!: TaprootAssetInfo | null;
	public taproot_assets!: TaprootAssets | null;
	public mint_info!: MintInfo | null;
	public mint_balances!: MintBalance[] | null;
	public mint_keysets!: MintKeyset[] | null;
	public mint_reserves: MintReserves | null = null;
	public mint_activity_summary = signal<MintActivitySummary | null>(null);
	public mint_icon_data!: string | null;
	public mint_connections = signal<PublicUrl[]>([]);

	public readonly ecash_balances = signal<EcashBalance[]>([]);
	public readonly ecash_mints = signal<EcashMint[]>([]);
	public readonly ecash_seed = signal<EcashSeed | null>(null);
	public readonly loading_ecash_balances = signal<boolean>(true);
	public readonly loading_ecash_mints = signal<boolean>(true);
	public readonly loading_ecash_seed = signal<boolean>(true);
	public readonly is_admin = signal<boolean>(false);

	public readonly enabled_bitcoin = computed(() => this.configService.config.bitcoin.enabled);
	public readonly enabled_lightning = computed(() => this.configService.config.lightning.enabled);
	public readonly enabled_taproot_assets = computed(() => this.configService.config.taproot_assets.enabled);
	public readonly enabled_mint = computed(() => this.configService.config.mint.enabled);
	// Loading from the moment a flag turns on, so no section renders before its data
	public readonly loading_bitcoin = computed(() => this.enabled_bitcoin() && !this.loaded_bitcoin());
	public readonly loading_lightning = computed(() => this.enabled_lightning() && !this.loaded_lightning());
	public readonly loading_taproot_assets = computed(() => this.enabled_taproot_assets() && !this.loaded_taproot_assets());
	public readonly loading_mint = computed(() => this.enabled_mint() && !this.loaded_mint());

	public bitcoin_txfee_form: FormGroup = new FormGroup({
		target: new FormControl(1),
	});

	public get preparing_bitcoin(): boolean {
		return this.loading_bitcoin() || this.loading_lightning() || this.loading_taproot_assets() || this.errors_bitcoin.length > 0;
	}
	public get preparing_lightning(): boolean {
		return (
			this.loading_lightning() ||
			this.loading_taproot_assets() ||
			this.errors_lightning.length > 0 ||
			this.errors_taproot_assets.length > 0
		);
	}
	public get preparing_mint(): boolean {
		return this.loading_mint() || this.errors_mint.length > 0;
	}

	private readonly loaded_bitcoin = signal<boolean>(false);
	private readonly loaded_lightning = signal<boolean>(false);
	private readonly loaded_taproot_assets = signal<boolean>(false);
	private readonly loaded_mint = signal<boolean>(false);

	private subscriptions: Subscription = new Subscription();
	private bitcoin_subscriptions: Subscription = new Subscription();

	constructor(
		private configService: ConfigService,
		private settingAppService: SettingAppService,
		private settingDeviceService: SettingDeviceService,
		private bitcoinService: BitcoinService,
		private lightningService: LightningService,
		private taprootAssetsService: TaprootAssetsService,
		private mintService: MintService,
		private publicService: PublicService,
		private breakpointObserver: BreakpointObserver,
		private router: Router,
		private cdr: ChangeDetectorRef,
	) {
		this.enabled_bitcoin_oracle = this.settingAppService.getSetting('bitcoin_oracle').value;
		this.version = this.configService.config.mode.version;
		followService(this.enabled_bitcoin, () => this.startBitcoin());
		followService(this.enabled_lightning, () => this.startLightning());
		followService(this.enabled_taproot_assets, () => this.startTaprootAssets());
		followService(this.enabled_mint, () => this.startMint());
	}

	/* *******************************************************
	   Initalization                      
	******************************************************** */

	ngOnInit(): void {
		if (this.enabled_bitcoin_oracle) this.subscriptions.add(this.getBitcoinOraclePriceSubscription());
		this.initEcash();
		this.subscriptions.add(this.getBreakpointSubscription());
	}

	/** Loads the bitcoin section and follows new blocks; stopping clears what the next start would read */
	private startBitcoin(): Subscription {
		this.bitcoin_subscriptions = new Subscription(() => {
			this.loaded_bitcoin.set(false);
			this.errors_bitcoin = [];
			this.bitcoin_blockchain_info = null;
			this.bitcoin_block = null;
		});
		this.bitcoin_subscriptions.add(this.getBitcoin());
		this.bitcoin_subscriptions.add(this.getBitcoinBlockSubscription());
		return this.bitcoin_subscriptions;
	}

	/** Loads the lightning section; stopping clears its errors */
	private startLightning(): Subscription {
		const subscription = new Subscription(() => {
			this.loaded_lightning.set(false);
			this.errors_lightning = [];
		});
		subscription.add(this.getLightning());
		return subscription;
	}

	/** Loads the taproot assets shown in the bitcoin and lightning sections; stopping clears its errors */
	private startTaprootAssets(): Subscription {
		const subscription = new Subscription(() => {
			this.loaded_taproot_assets.set(false);
			this.errors_taproot_assets = [];
		});
		subscription.add(this.getTaprootAssets());
		return subscription;
	}

	/** Loads the mint section; stopping clears what the next start would show if it failed */
	private startMint(): Subscription {
		const subscription = new Subscription(() => {
			this.loaded_mint.set(false);
			this.loading_mint_icon = true;
			this.errors_mint = [];
			this.mint_info = null;
			this.mint_balances = null;
			this.mint_keysets = null;
			this.mint_reserves = null;
			this.mint_icon_data = null;
		});
		subscription.add(this.getMint());
		subscription.add(this.getMintReserves());
		subscription.add(this.loadMintActivitySummary(MintActivityPeriod.Day));
		return subscription;
	}

	/** Every user has a wallet: its balances, mints and seed each load on their own, so one failing leaves the others, and whether the user is the admin who issues */
	private initEcash(): void {
		this.subscriptions.add(this.getUserSubscription());
		this.subscriptions.add(this.loadEcash(this.ecashService.loadBalances(), this.ecash_balances, this.loading_ecash_balances));
		this.subscriptions.add(this.loadEcash(this.ecashService.loadMints(), this.ecash_mints, this.loading_ecash_mints));
		this.subscriptions.add(this.loadEcash(this.ecashService.loadSeed(), this.ecash_seed, this.loading_ecash_seed));
	}

	/** Loads one part of the wallet into its signal */
	private loadEcash<T>(source: Observable<T>, value: WritableSignal<T>, loading: WritableSignal<boolean>): Subscription {
		return source.subscribe({
			next: (data) => {
				value.set(data);
				loading.set(false);
			},
			error: (error) => {
				console.error(error);
				loading.set(false);
			},
		});
	}

	/* *******************************************************
		Subscriptions
	******************************************************** */

	/** Tracks whether the current user is an admin */
	private getUserSubscription(): Subscription {
		return this.crewService.user$.subscribe((user) => this.is_admin.set(user?.is_admin ?? false));
	}

	private getBitcoinBlockSubscription(): Subscription {
		return this.bitcoinService.bitcoin_blockcount$.subscribe((blockcount: BitcoinBlockCount | null) => {
			if (!blockcount) return;
			if (this.bitcoin_blockcount && blockcount.height > this.bitcoin_blockcount?.height) this.refreshBitcoinMempool();
			this.bitcoin_blockcount = blockcount;
			this.cdr.detectChanges();
		});
	}

	private getBitcoinBlockchainSubscription(): Subscription {
		this.loaded_bitcoin.set(true);
		this.cdr.detectChanges();
		return timer(0, 5000)
			.pipe(
				switchMap(() => this.bitcoinService.getBitcoinBlockchainInfo()),
				catchError((error) => {
					console.error('Failed to fetch blockchain info, polling stopped:', error);
					return EMPTY;
				}),
			)
			.subscribe({
				next: async (blockchain_info: BitcoinBlockchainInfo) => {
					this.bitcoin_blockchain_info = blockchain_info;
					this.bitcoin_subscriptions.add(this.getBitcoinBlock());
					this.cdr.detectChanges();
				},
			});
	}

	private getBitcoinOraclePriceSubscription(): Subscription {
		return this.bitcoinService.loadBitcoinOraclePrice().subscribe((price) => {
			this.bitcoin_oracle_price.set(price);
		});
	}

	public getBreakpointSubscription(): Subscription {
		return this.breakpointObserver.observe([Breakpoints.XSmall, Breakpoints.Small, Breakpoints.Medium]).subscribe((result) => {
			if (result.breakpoints[Breakpoints.XSmall]) {
				this.device_type.set('mobile');
			} else if (result.breakpoints[Breakpoints.Small] || result.breakpoints[Breakpoints.Medium]) {
				this.device_type.set('tablet');
			} else {
				this.device_type.set('desktop');
			}
		});
	}

	/* *******************************************************
		Data                      
	******************************************************** */

	private getBitcoin(): Subscription {
		return forkJoin({
			blockchain: this.bitcoinService.loadBitcoinBlockchainInfo(),
			network: this.bitcoinService.loadBitcoinNetworkInfo(),
		})
			.pipe(
				tap(({blockchain, network}) => {
					this.bitcoin_blockchain_info = blockchain;
					this.bitcoin_network_info = network;
					this.setBitcoinConnections();
				}),
				catchError((error) => {
					this.errors_bitcoin = error.errors;
					this.cdr.detectChanges();
					return EMPTY;
				}),
			)
			.subscribe({
				// Not finalize, which would also run when bitcoin turns off mid-load
				complete: () => {
					this.bitcoin_subscriptions.add(
						this.bitcoin_blockchain_info?.is_synced ? this.getBitcoinMempool() : this.getBitcoinBlockchainSubscription(),
					);
					this.cdr.detectChanges();
				},
			});
	}

	private getBitcoinMempool(): Subscription {
		return forkJoin({
			block: this.bitcoinService.getBlock(this.bitcoin_blockchain_info?.bestblockhash ?? ''),
			block_template: this.bitcoinService.getBitcoinBlockTemplate(),
			mempool_info: this.bitcoinService.getBitcoinMempoolInfo(),
			txfee: this.bitcoinService.getBitcoinTransactionFeeEstimates([this.bitcoin_txfee_form.value.target]),
		})
			.pipe(
				tap(({block, block_template, mempool_info, txfee}) => {
					this.bitcoin_block = block;
					this.bitcoin_block_template = block_template;
					this.bitcoin_mempool_info = mempool_info;
					this.bitcoin_txfee_estimate = txfee[0] ?? null;
				}),
				catchError((error) => {
					this.errors_bitcoin = error.errors;
					this.cdr.detectChanges();
					return EMPTY;
				}),
			)
			.subscribe({
				complete: () => {
					this.loaded_bitcoin.set(true);
					this.cdr.detectChanges();
				},
			});
	}

	private refreshBitcoinMempool(): void {
		this.bitcoin_subscriptions.add(
			this.bitcoinService.getBitcoinBlockchainInfo().subscribe((blockchain_info: BitcoinBlockchainInfo) => {
				this.bitcoin_blockchain_info = blockchain_info;
				this.bitcoin_subscriptions.add(this.getBitcoinMempool());
			}),
		);
	}

	private getBitcoinBlock(): Subscription {
		return this.bitcoinService.getBlock(this.bitcoin_blockchain_info?.bestblockhash ?? '').subscribe((block) => {
			this.bitcoin_block = block;
			this.cdr.detectChanges();
		});
	}

	private getBitcoinFeeEstimate(): void {
		this.bitcoinService.getBitcoinTransactionFeeEstimates([this.bitcoin_txfee_form.value.target]).subscribe((txfee) => {
			this.bitcoin_txfee_estimate = txfee[0] ?? null;
			this.cdr.detectChanges();
		});
	}

	private getLightning(): Subscription {
		return forkJoin({
			info: this.lightningService.loadLightningInfo(),
			accounts: this.lightningService.loadLightningAccounts(),
			channels: this.lightningService.loadLightningChannels(),
			closed_channels: this.lightningService.loadLightningClosedChannels(),
		})
			.pipe(
				tap(({info, accounts, channels, closed_channels}) => {
					this.lightning_info = info;
					this.lightning_accounts = accounts;
					this.lightning_channels = channels;
					this.lightning_closed_channels = closed_channels;
					this.setLightningConnections();
				}),
				catchError((error) => {
					this.errors_lightning = error.errors;
					this.cdr.detectChanges();
					return EMPTY;
				}),
			)
			.subscribe({
				complete: () => {
					this.loaded_lightning.set(true);
					this.cdr.detectChanges();
				},
			});
	}

	private getTaprootAssets(): Subscription {
		return forkJoin({
			info: this.taprootAssetsService.loadTaprootAssetsInfo(),
			assets: this.taprootAssetsService.loadTaprootAssets(),
		})
			.pipe(
				tap(({info, assets}) => {
					this.taproot_assets_info = info;
					this.taproot_assets = assets;
				}),
				catchError((error) => {
					this.errors_taproot_assets = error.errors;
					this.cdr.detectChanges();
					return EMPTY;
				}),
			)
			.subscribe({
				complete: () => {
					this.loaded_taproot_assets.set(true);
					this.cdr.detectChanges();
				},
			});
	}

	private getMint(): Subscription {
		return forkJoin({
			info: this.mintService.loadMintInfo(),
			balances: this.mintService.loadMintBalances(),
			keysets: this.mintService.loadMintKeysets(),
		})
			.pipe(
				tap(({info, balances, keysets}) => {
					this.mint_info = info;
					this.mint_balances = balances;
					this.mint_keysets = keysets;
				}),
				catchError((error) => {
					this.errors_mint = error.errors;
					return EMPTY;
				}),
			)
			.subscribe({
				complete: () => {
					this.loaded_mint.set(true);
					this.setMintIcon();
					this.setMintConnections();
					this.cdr.detectChanges();
				},
			});
	}

	/** Loads the reserves backing the mint, apart from the mint itself so a failure here never hides it */
	private getMintReserves(): Subscription {
		this.loading_mint_reserves = true;
		this.errors_mint_reserves = [];
		return this.mintService
			.loadMintReserves()
			.pipe(
				tap((reserves) => {
					this.mint_reserves = reserves;
				}),
				catchError((error) => {
					this.errors_mint_reserves = error.errors;
					return EMPTY;
				}),
				finalize(() => {
					this.loading_mint_reserves = false;
					this.cdr.detectChanges();
				}),
			)
			.subscribe();
	}

	/** Loads the mint activity summary for the given period */
	private loadMintActivitySummary(period: MintActivityPeriod): Subscription {
		this.loading_mint_activity.set(true);
		this.error_mint_activity.set(false);
		const timezone = this.settingDeviceService.getTimezone();
		return this.mintService
			.loadMintActivitySummary(period, timezone)
			.pipe(
				tap((summary) => {
					this.mint_activity_summary.set(summary);
				}),
				catchError(() => {
					this.error_mint_activity.set(true);
					return EMPTY;
				}),
				finalize(() => {
					this.loading_mint_activity.set(false);
				}),
			)
			.subscribe();
	}

	/* *******************************************************
		Data Post
	******************************************************** */

	private async setMintIcon(): Promise<void> {
		if (this.mint_info?.icon_url) {
			const image = await firstValueFrom(this.publicService.getPublicImageData(this.mint_info?.icon_url));
			this.mint_icon_data = image?.data ?? null;
		}
		this.loading_mint_icon = false;
	}

	private async setMintConnections(): Promise<void> {
		if (!this.mint_info?.urls) return;
		if (this.mint_info.urls.length === 0) return;
		const test_urls = this.mint_info.urls.map((url) => {
			return `${url.replace(/\/$/, '')}${this.configService.config.mint.critical_path}`;
		});
		this.publicService.getPublicUrlsData(test_urls).subscribe((urls) => {
			this.mint_connections.set(urls);
		});
	}

	/** Tests Bitcoin node TCP port reachability */
	private setBitcoinConnections(): void {
		const addresses = this.bitcoin_network_info?.localaddresses ?? [];
		if (addresses.length === 0) return;
		const targets = addresses.map((addr) => ({host: addr.address, port: addr.port}));
		this.publicService.getPublicPortsData(targets).subscribe((results) => {
			this.bitcoin_connections.set(results);
		});
	}

	/** Tests Lightning node TCP port reachability */
	private setLightningConnections(): void {
		const uris = this.lightning_info?.uris ?? [];
		if (uris.length === 0) return;
		const targets = uris.map((uri) => {
			const address_part = uri.split('@')[1];
			const [host, port_str] = address_part.split(':');
			return {host, port: parseInt(port_str, 10)};
		});
		this.publicService.getPublicPortsData(targets).subscribe((results) => {
			this.lightning_connections.set(results);
		});
	}

	/* *******************************************************
		Actions Up                      
	******************************************************** */

	public onNavigate(route: string): void {
		this.router.navigate([`/${route}`]);
	}

	/** Goes to the wallet page, which opens what was picked here in the same unit */
	public onEcashOpen(intent: EcashWalletIntent): void {
		this.router.navigate(['/ecash'], {state: {ecash: intent}});
	}

	public onTargetChange(): void {
		this.getBitcoinFeeEstimate();
	}

	public onMintActivityPeriodChange(period: MintActivityPeriod): void {
		this.mintService.clearActivityCache();
		this.loadMintActivitySummary(period);
	}

	/** Saves the reserve sources, then reloads reserves */
	public onReserveSourcesChange(sources: MintReserveSource[]): void {
		this.settingAppService.updateSettings([SettingKey.MintReserveSources], [JSON.stringify(sources)]).subscribe({
			next: () => {
				this.mintService.clearSolvencyCache();
				this.getMintReserves();
			},
			error: (error: unknown) => {
				const message = getRequestErrorMessage(error);
				if (message) this.eventService.registerEvent(new EventData({type: 'ERROR', message}));
			},
		});
	}

	/* *******************************************************
		Destroy                    
	******************************************************** */

	ngOnDestroy(): void {
		this.subscriptions.unsubscribe();
	}
}
