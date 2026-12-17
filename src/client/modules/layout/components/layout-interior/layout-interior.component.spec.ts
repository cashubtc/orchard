/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {HttpTestingController, type TestRequest} from '@angular/common/http/testing';
/* Vendor Dependencies */
import {of} from 'rxjs';
/* Application Dependencies */
import {ConfigService} from '@client/modules/config/services/config.service';
import {OrcErrorModule} from '@client/modules/error/error.module';
import {MintService} from '@client/modules/mint/services/mint/mint.service';
import {BitcoinService} from '@client/modules/bitcoin/services/bitcoin/bitcoin.service';
/* Native Dependencies */
import {OrcRoutingModule} from '@client/modules/routing/routing.module';
/* Local Dependencies */
import {LayoutInteriorComponent} from './layout-interior.component';

describe('LayoutInteriorComponent', () => {
	let component: LayoutInteriorComponent;
	let fixture: ComponentFixture<LayoutInteriorComponent>;
	let configService: ConfigService;
	let http: HttpTestingController;
	let load_mint_info: jasmine.Spy;
	let load_bitcoin_info: jasmine.Spy;
	const original_config = (window as any).__config__;

	/** Build the layout and run its first change detection. */
	function create(): void {
		fixture = TestBed.createComponent(LayoutInteriorComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	}

	/** Answer the pending service_status request with only the mint enabled. */
	function loadMintOnly(): void {
		configService.loadStatus().subscribe();
		const request: TestRequest = http.expectOne((req) => String(req.body?.query).includes('service_status'));
		request.flush({
			data: {
				service_status: [
					{service: 'mint', enabled: true, type: 'cdk', source: 'environment', database_type: 'sqlite', metrics: false},
				],
			},
		});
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
		load_mint_info = spyOn(TestBed.inject(MintService), 'loadMintInfo').and.returnValue(of());
		load_bitcoin_info = spyOn(TestBed.inject(BitcoinService), 'loadBitcoinBlockchainInfo').and.returnValue(of());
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

	it('should start enabled services in ngOnInit when status is already loaded', () => {
		loadMintOnly();
		create();
		expect(load_mint_info).toHaveBeenCalledTimes(1);
		expect(load_bitcoin_info).not.toHaveBeenCalled();
	});

	it('should follow the service flags and start services once after a late status load', () => {
		create();
		expect(component.enabled_mint()).toBeFalse();
		expect(load_mint_info).not.toHaveBeenCalled();

		loadMintOnly();
		fixture.detectChanges();
		expect(component.enabled_mint()).toBeTrue();
		expect(component.enabled_bitcoin()).toBeFalse();
		expect(load_mint_info).toHaveBeenCalledTimes(1);

		configService.status_loaded.set(false);
		fixture.detectChanges();
		configService.status_loaded.set(true);
		fixture.detectChanges();
		expect(load_mint_info).toHaveBeenCalledTimes(1);
		expect(load_bitcoin_info).not.toHaveBeenCalled();
	});
});
