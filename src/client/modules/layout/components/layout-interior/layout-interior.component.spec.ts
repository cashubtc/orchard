/* Core Dependencies */
import {ComponentFixture, TestBed, fakeAsync, tick} from '@angular/core/testing';
import {HttpTestingController, type TestRequest} from '@angular/common/http/testing';
/* Vendor Dependencies */
import {BehaviorSubject, of, throwError} from 'rxjs';
/* Application Dependencies */
import {ConfigService} from '@client/modules/config/services/config.service';
import {OrcErrorModule} from '@client/modules/error/error.module';
import {MintService} from '@client/modules/mint/services/mint/mint.service';
import {BitcoinService} from '@client/modules/bitcoin/services/bitcoin/bitcoin.service';
import {LightningService} from '@client/modules/lightning/services/lightning/lightning.service';
import {BitcoinBlockchainInfo} from '@client/modules/bitcoin/classes/bitcoin-blockchain-info.class';
import {LightningInfo} from '@client/modules/lightning/classes/lightning-info.class';
import {MintInfo} from '@client/modules/mint/classes/mint-info.class';
/* Native Dependencies */
import {OrcRoutingModule} from '@client/modules/routing/routing.module';
/* Local Dependencies */
import {LayoutInteriorComponent} from './layout-interior.component';
/* Shared Dependencies */
import {type OrchardBitcoinBlockCount, ServiceKind, ServiceSource} from '@shared/generated.types';

describe('LayoutInteriorComponent', () => {
	let component: LayoutInteriorComponent;
	let fixture: ComponentFixture<LayoutInteriorComponent>;
	let configService: ConfigService;
	let http: HttpTestingController;
	let bitcoinService: BitcoinService;
	let load_mint_info: jasmine.Spy;
	let load_bitcoin_info: jasmine.Spy;
	const original_config = (window as any).__config__;

	/** Build the layout and run its first change detection. */
	function create(): void {
		fixture = TestBed.createComponent(LayoutInteriorComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	}

	/** Fetch service_status again and answer with only the given services on. */
	function reloadStatus(...enabled: ServiceKind[]): void {
		configService.reloadStatus().subscribe();
		const request: TestRequest = http.expectOne((req) => String(req.body?.query).includes('service_status'));
		request.flush({data: {service_status: enabled.map((service) => ({service, enabled: true, source: ServiceSource.Orchard}))}});
	}

	beforeEach(async () => {
		(window as any).__config__ = {
			...original_config,
			bitcoin: {enabled: false},
			lightning: {enabled: false},
			taproot_assets: {enabled: false},
			mint: {enabled: false, type: 'cdk', critical_path: '/v1/info', database_type: 'sqlite', metrics: false},
		};
		await TestBed.configureTestingModule({
			imports: [OrcRoutingModule, OrcErrorModule],
			declarations: [LayoutInteriorComponent],
		}).compileComponents();

		configService = TestBed.inject(ConfigService);
		http = TestBed.inject(HttpTestingController);
		bitcoinService = TestBed.inject(BitcoinService);
		load_mint_info = spyOn(TestBed.inject(MintService), 'loadMintInfo').and.returnValue(of());
		load_bitcoin_info = spyOn(bitcoinService, 'loadBitcoinBlockchainInfo').and.returnValue(of());
	});

	afterEach(() => {
		(window as any).__config__ = original_config;
	});

	it('should create', () => {
		create();
		expect(component).toBeTruthy();
	});

	it('should show the sections while service status is fine', () => {
		create();
		expect(fixture.nativeElement.querySelector('router-outlet')).not.toBeNull();
		expect(fixture.nativeElement.querySelector('orc-error-resolve')).toBeNull();
	});

	it('should show the status error in place of the sections until it clears', () => {
		create();
		configService.status_error.set({message: 'SettingError', code: 10001, details: 'Status failed'});
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('router-outlet')).toBeNull();
		expect(fixture.nativeElement.querySelector('orc-error-resolve')?.textContent).toContain('Status failed');

		configService.status_error.set(null);
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('orc-error-resolve')).toBeNull();
		expect(fixture.nativeElement.querySelector('router-outlet')).not.toBeNull();
	});

	it('should start enabled services at once when status is already loaded', () => {
		reloadStatus(ServiceKind.Mint);
		create();
		expect(load_mint_info).toHaveBeenCalledTimes(1);
		expect(load_bitcoin_info).not.toHaveBeenCalled();
	});

	it('should start a service when its flag turns on and leave it running while the flag stays on', () => {
		create();
		expect(component.enabled_mint()).toBeFalse();
		expect(load_mint_info).not.toHaveBeenCalled();

		reloadStatus(ServiceKind.Mint);
		fixture.detectChanges();
		expect(component.enabled_mint()).toBeTrue();
		expect(component.enabled_bitcoin()).toBeFalse();
		expect(load_mint_info).toHaveBeenCalledTimes(1);

		reloadStatus(ServiceKind.Mint);
		fixture.detectChanges();
		expect(load_mint_info).toHaveBeenCalledTimes(1);
		expect(load_bitcoin_info).not.toHaveBeenCalled();
	});

	it('should stop polling bitcoin and reset its status when its flag turns off, then poll once again when it turns on', fakeAsync(() => {
		const info = new BehaviorSubject({initialblockdownload: true} as BitcoinBlockchainInfo);
		spyOnProperty(bitcoinService, 'bitcoin_blockchain_info$').and.returnValue(info);
		const get_block_count = spyOn(bitcoinService, 'getBlockCount').and.returnValue(of({height: 100} as OrchardBitcoinBlockCount));
		reloadStatus(ServiceKind.Bitcoin);
		create();
		tick(60000);
		expect(get_block_count).toHaveBeenCalledTimes(2);
		expect(component.online_bitcoin()).toBeTrue();
		expect(component.syncing_bitcoin()).toBeTrue();
		expect(component.block_count()).toBe(100);

		reloadStatus();
		fixture.detectChanges();
		tick(60000);
		expect(get_block_count).toHaveBeenCalledTimes(2);
		expect(info.observed).toBeFalse();
		expect(component.online_bitcoin()).toBeFalse();
		expect(component.syncing_bitcoin()).toBeFalse();
		expect(component.block_count()).toBe(0);

		reloadStatus(ServiceKind.Bitcoin);
		fixture.detectChanges();
		tick(0);
		expect(load_bitcoin_info).toHaveBeenCalledTimes(2);
		expect(get_block_count).toHaveBeenCalledTimes(3);
		fixture.destroy();
		expect(info.observed).toBeFalse();
	}));

	it('should stop polling the block count after a failure and poll again once bitcoin is switched back on', fakeAsync(() => {
		spyOn(console, 'error');
		const get_block_count = spyOn(bitcoinService, 'getBlockCount').and.returnValue(throwError(() => new Error('node down')));
		reloadStatus(ServiceKind.Bitcoin);
		create();
		tick(60000);
		expect(get_block_count).toHaveBeenCalledTimes(1);

		reloadStatus();
		fixture.detectChanges();
		reloadStatus(ServiceKind.Bitcoin);
		fixture.detectChanges();
		tick(0);
		expect(get_block_count).toHaveBeenCalledTimes(2);
	}));

	it('should reset only the status of the service that turned off', () => {
		const lightning_info = new BehaviorSubject({synced_to_chain: false} as LightningInfo);
		spyOnProperty(TestBed.inject(LightningService), 'lightning_info$').and.returnValue(lightning_info);
		spyOnProperty(TestBed.inject(MintService), 'mint_info$').and.returnValue(new BehaviorSubject({} as MintInfo));
		reloadStatus(ServiceKind.Lightning, ServiceKind.Mint);
		create();
		expect(component.online_lightning()).toBeTrue();
		expect(component.syncing_lightning()).toBeTrue();
		expect(component.online_mint()).toBeTrue();

		reloadStatus(ServiceKind.Mint);
		fixture.detectChanges();
		expect(lightning_info.observed).toBeFalse();
		expect(component.online_lightning()).toBeFalse();
		expect(component.syncing_lightning()).toBeFalse();
		expect(component.online_mint()).toBeTrue();

		reloadStatus();
		fixture.detectChanges();
		expect(component.online_mint()).toBeFalse();
		expect(load_mint_info).toHaveBeenCalledTimes(1);
	});
});
