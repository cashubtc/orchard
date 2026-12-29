/* Core Dependencies */
import {ComponentFixture, TestBed, fakeAsync, tick} from '@angular/core/testing';
import {HttpTestingController} from '@angular/common/http/testing';
import {Router, provideRouter} from '@angular/router';
/* Vendor Dependencies */
import {NEVER, Subject, of} from 'rxjs';
/* Application Dependencies */
import {ConfigService} from '@client/modules/config/services/config.service';
import {BitcoinService} from '@client/modules/bitcoin/services/bitcoin/bitcoin.service';
import {LightningService} from '@client/modules/lightning/services/lightning/lightning.service';
import {TaprootAssetsService} from '@client/modules/tapass/services/taproot-assets.service';
import {MintService} from '@client/modules/mint/services/mint/mint.service';
import {BitcoinBlockchainInfo} from '@client/modules/bitcoin/classes/bitcoin-blockchain-info.class';
import {BitcoinNetworkInfo} from '@client/modules/bitcoin/classes/bitcoin-network-info.class';
import {LightningInfo} from '@client/modules/lightning/classes/lightning-info.class';
import {TaprootAssetInfo} from '@client/modules/tapass/classes/taproot-asset-info.class';
import {TaprootAssets} from '@client/modules/tapass/classes/taproot-assets.class';
/* Native Dependencies */
import {OrcIndexSubsectionDashboardModule} from '@client/modules/index/modules/index-subsection-dashboard/index-subsection-dashboard.module';
/* Local Dependencies */
import {IndexSubsectionDashboardComponent} from './index-subsection-dashboard.component';
/* Shared Dependencies */
import {ServiceKind} from '@shared/generated.types';

describe('IndexSubsectionDashboardComponent', () => {
	let component: IndexSubsectionDashboardComponent;
	let fixture: ComponentFixture<IndexSubsectionDashboardComponent>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcIndexSubsectionDashboardModule],
			providers: [provideRouter([])],
		}).compileComponents();

		fixture = TestBed.createComponent(IndexSubsectionDashboardComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	describe('services turning on and off while open', () => {
		const services = ['bitcoin', 'lightning', 'mint'];
		let bitcoinService: BitcoinService;
		let lightningService: LightningService;
		let lightning_info: Subject<LightningInfo>;
		let taproot_assets: Subject<TaprootAssets>;
		let load_taproot_assets: jasmine.Spy;
		let load_mint_info: jasmine.Spy;

		/** Fetch service_status again, answer with only the given services on and render. */
		function reloadStatus(...enabled: ServiceKind[]): void {
			TestBed.inject(ConfigService).reloadStatus().subscribe();
			TestBed.inject(HttpTestingController)
				.expectOne((req) => String(req.body?.query).includes('service_status'))
				.flush({data: {service_status: enabled.map((service) => ({service, enabled: true}))}});
			fixture.detectChanges();
		}

		/** The page's text for a service's header, where its version shows once loaded. */
		function headerText(service: string): string {
			return fixture.nativeElement.querySelector(`orc-index-subsection-dashboard-${service}-header`).textContent;
		}

		/** Which services show their not-enabled view. */
		function disabledServices(): string[] {
			return services.filter((service) => fixture.nativeElement.querySelector(`orc-index-subsection-dashboard-${service}-disabled`));
		}

		beforeEach(() => {
			fixture.destroy();
			bitcoinService = TestBed.inject(BitcoinService);
			lightningService = TestBed.inject(LightningService);
			lightning_info = new Subject();
			taproot_assets = new Subject();
			const taprootAssetsService = TestBed.inject(TaprootAssetsService);
			spyOn(lightningService, 'loadLightningInfo').and.returnValue(lightning_info);
			spyOn(lightningService, 'loadLightningAccounts').and.returnValue(of([]));
			spyOn(lightningService, 'loadLightningChannels').and.returnValue(of([]));
			spyOn(lightningService, 'loadLightningClosedChannels').and.returnValue(of([]));
			spyOn(taprootAssetsService, 'loadTaprootAssetsInfo').and.returnValue(of({} as TaprootAssetInfo));
			load_taproot_assets = spyOn(taprootAssetsService, 'loadTaprootAssets').and.returnValue(taproot_assets);
			load_mint_info = spyOn(TestBed.inject(MintService), 'loadMintInfo').and.callThrough();
			fixture = TestBed.createComponent(IndexSubsectionDashboardComponent);
			component = fixture.componentInstance;
		});

		/** Answer the lightning info load. */
		function answerLightning(): void {
			lightning_info.next({version: '0.20.0-beta', uris: [] as string[]} as LightningInfo);
			lightning_info.complete();
			fixture.detectChanges();
		}

		it('loads each enabled service once on open', () => {
			const load_bitcoin_info = spyOn(bitcoinService, 'loadBitcoinBlockchainInfo').and.callThrough();
			fixture.detectChanges();
			expect(load_bitcoin_info).toHaveBeenCalledTimes(1);
			expect(lightningService.loadLightningInfo).toHaveBeenCalledTimes(1);
			expect(load_mint_info).toHaveBeenCalledTimes(1);
			expect(load_taproot_assets).not.toHaveBeenCalled();
			expect(disabledServices()).toEqual([]);
		});

		it('loads lightning when it turns on, showing it as loading until the data arrives', () => {
			reloadStatus();
			expect(disabledServices()).toEqual(services);

			reloadStatus(ServiceKind.Lightning);
			expect(lightningService.loadLightningInfo).toHaveBeenCalledTimes(1);
			expect(component.preparing_lightning).toBeTrue();
			expect(disabledServices()).toEqual(['bitcoin', 'mint']);

			answerLightning();
			expect(component.preparing_lightning).toBeFalse();
			expect(headerText('lightning')).toContain('0.20.0-beta');
		});

		it('holds the lightning section back while taproot assets turn on and load', () => {
			reloadStatus(ServiceKind.Lightning);
			answerLightning();
			expect(component.preparing_lightning).toBeFalse();

			reloadStatus(ServiceKind.Lightning, ServiceKind.TaprootAssets);
			expect(load_taproot_assets).toHaveBeenCalledTimes(1);
			expect(component.preparing_lightning).toBeTrue();
			taproot_assets.next({assets: []} as unknown as TaprootAssets);
			taproot_assets.complete();
			fixture.detectChanges();
			expect(component.preparing_lightning).toBeFalse();
			expect(lightningService.loadLightningInfo).toHaveBeenCalledTimes(1);
		});

		it('drops a load in progress and any error when the service turns off', () => {
			reloadStatus(ServiceKind.Lightning);
			lightning_info.error({errors: [{code: 40001, message: 'LightningRPCError'}]});
			fixture.detectChanges();
			expect(component.errors_lightning.length).toBe(1);
			reloadStatus();
			expect(component.errors_lightning).toEqual([]);
			expect(disabledServices()).toEqual(services);

			lightning_info = new Subject();
			(lightningService.loadLightningInfo as jasmine.Spy).and.returnValue(lightning_info);
			reloadStatus(ServiceKind.Lightning);
			expect(lightning_info.observed).toBeTrue();
			reloadStatus();
			expect(lightning_info.observed).toBeFalse();
			expect(component.preparing_lightning).toBeFalse();
		});

		it('loads the mint when it turns on', () => {
			reloadStatus();
			expect(load_mint_info).not.toHaveBeenCalled();
			reloadStatus(ServiceKind.Mint);
			expect(load_mint_info).toHaveBeenCalledTimes(1);
			expect(component.preparing_mint).toBeTrue();
			reloadStatus();
			expect(component.preparing_mint).toBeFalse();
			expect(disabledServices()).toEqual(services);
		});

		it('polls a syncing bitcoin node only while bitcoin is on', fakeAsync(() => {
			const syncing = {is_synced: false} as BitcoinBlockchainInfo;
			spyOn(bitcoinService, 'loadBitcoinBlockchainInfo').and.returnValue(of(syncing));
			spyOn(bitcoinService, 'loadBitcoinNetworkInfo').and.returnValue(of({localaddresses: []} as unknown as BitcoinNetworkInfo));
			spyOn(bitcoinService, 'getBlock').and.returnValue(NEVER);
			const poll = spyOn(bitcoinService, 'getBitcoinBlockchainInfo').and.returnValue(of(syncing));
			reloadStatus(ServiceKind.Bitcoin);
			tick(5000);
			expect(poll).toHaveBeenCalledTimes(2);
			reloadStatus();
			tick(10000);
			expect(poll).toHaveBeenCalledTimes(2);
			reloadStatus(ServiceKind.Bitcoin);
			tick(0);
			expect(poll).toHaveBeenCalledTimes(3);
			fixture.destroy();
		}));

		it('starts no bitcoin follow-up when bitcoin turns off mid-load', fakeAsync(() => {
			const blockchain_info = new Subject<BitcoinBlockchainInfo>();
			spyOn(bitcoinService, 'loadBitcoinBlockchainInfo').and.returnValue(blockchain_info);
			const poll = spyOn(bitcoinService, 'getBitcoinBlockchainInfo').and.returnValue(NEVER);
			reloadStatus(ServiceKind.Bitcoin);
			expect(blockchain_info.observed).toBeTrue();
			reloadStatus();
			tick(5000);
			expect(blockchain_info.observed).toBeFalse();
			expect(poll).not.toHaveBeenCalled();
		}));

		it('shows a failed taproot assets load in the bitcoin section', fakeAsync(() => {
			spyOn(bitcoinService, 'loadBitcoinBlockchainInfo').and.returnValue(of({is_synced: false} as BitcoinBlockchainInfo));
			spyOn(bitcoinService, 'loadBitcoinNetworkInfo').and.returnValue(of({localaddresses: []} as unknown as BitcoinNetworkInfo));
			spyOn(bitcoinService, 'getBitcoinBlockchainInfo').and.returnValue(NEVER);
			reloadStatus(ServiceKind.Bitcoin, ServiceKind.TaprootAssets);
			taproot_assets.error({errors: [{code: 50001, message: 'TapassRPCError'}]});
			fixture.detectChanges();
			const wallet: HTMLElement = fixture.nativeElement.querySelector('orc-bitcoin-general-wallet-summary');
			expect(wallet.querySelectorAll('.wallet-summary-error').length).toBe(1);
			fixture.destroy();
		}));

		it('clears a failed lightning load from the bitcoin section when lightning turns off', fakeAsync(() => {
			spyOn(bitcoinService, 'loadBitcoinBlockchainInfo').and.returnValue(of({is_synced: false} as BitcoinBlockchainInfo));
			spyOn(bitcoinService, 'loadBitcoinNetworkInfo').and.returnValue(of({localaddresses: []} as unknown as BitcoinNetworkInfo));
			spyOn(bitcoinService, 'getBitcoinBlockchainInfo').and.returnValue(NEVER);
			reloadStatus(ServiceKind.Bitcoin, ServiceKind.Lightning);
			lightning_info.error({errors: [{code: 40001, message: 'LightningRPCError'}]});
			fixture.detectChanges();
			const wallet: HTMLElement = fixture.nativeElement.querySelector('orc-bitcoin-general-wallet-summary');
			expect(wallet.querySelector('.wallet-summary-error')).not.toBeNull();
			reloadStatus(ServiceKind.Bitcoin);
			expect(wallet.querySelector('.wallet-summary-card')).toBeNull();
			fixture.destroy();
		}));

		it('renders when bitcoin and lightning turn on together and bitcoin answers from cache', fakeAsync(() => {
			spyOn(bitcoinService, 'loadBitcoinBlockchainInfo').and.returnValue(of({is_synced: false} as BitcoinBlockchainInfo));
			spyOn(bitcoinService, 'loadBitcoinNetworkInfo').and.returnValue(of({localaddresses: []} as unknown as BitcoinNetworkInfo));
			spyOn(bitcoinService, 'getBitcoinBlockchainInfo').and.returnValue(NEVER);
			reloadStatus();
			expect(() => reloadStatus(ServiceKind.Bitcoin, ServiceKind.Lightning)).not.toThrow();
			expect(component.preparing_bitcoin).toBeTrue();
			fixture.destroy();
		}));
	});

	it('goes to the wallet page with what the ecash section asked it to open', () => {
		const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
		component.onEcashOpen({open: 'send', unit: 'usd'});
		expect(navigate).toHaveBeenCalledWith(['/ecash'], {state: {ecash: {open: 'send', unit: 'usd'}}});
	});
});
