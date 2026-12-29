/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {HttpTestingController, type TestRequest} from '@angular/common/http/testing';
/* Application Dependencies */
import {ConfigService} from '@client/modules/config/services/config.service';
import {CrewService} from '@client/modules/crew/services/crew/crew.service';
import {EventService} from '@client/modules/event/services/event/event.service';
import {SettingDeviceService} from '@client/modules/settings/services/setting-device/setting-device.service';
/* Native Dependencies */
import {OrcSettingsSubsectionAppModule} from '@client/modules/settings/modules/settings-subsection-app/settings-subsection-app.module';
/* Local Dependencies */
import {SettingsSubsectionAppComponent} from './settings-subsection-app.component';
/* Shared Dependencies */
import {ServiceKind, ServiceSource, UserRole, type OrchardServiceConnection, type OrchardServiceStatus} from '@shared/generated.types';

describe('SettingsSubsectionAppComponent', () => {
	let component: SettingsSubsectionAppComponent;
	let fixture: ComponentFixture<SettingsSubsectionAppComponent>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcSettingsSubsectionAppModule],
		}).compileComponents();

		fixture = TestBed.createComponent(SettingsSubsectionAppComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	/** Answers the service status request. */
	function loadStatus(service_status: OrchardServiceStatus[]): void {
		TestBed.inject(ConfigService).loadStatus().subscribe();
		TestBed.inject(HttpTestingController)
			.expectOne((req) => String(req.body?.query).includes('service_status'))
			.flush({data: {service_status}});
	}

	/** Signs in a user with this role. */
	function loadUser(role: UserRole): void {
		TestBed.inject(CrewService).loadUser().subscribe();
		TestBed.inject(HttpTestingController)
			.expectOne((req) => String(req.body?.query).includes('crew_user'))
			.flush({data: {crew_user: {id: '1', name: 'crew', role, active: true, created_at: 0}}});
		fixture.detectChanges();
	}

	/** Requests for the service connections that wait for an answer. */
	function connectionRequests(): TestRequest[] {
		return TestBed.inject(HttpTestingController).match((req) => String(req.body?.query).includes('service_connections'));
	}

	it('follows the service flags while open', () => {
		expect(component.bitcoin_enabled()).toBeTrue();
		loadStatus([]);
		expect(component.bitcoin_enabled()).toBeFalse();
		expect(component.config().lightning.enabled).toBeFalse();
	});

	it('shows a card per service, with an address for an admin', () => {
		loadStatus(
			Object.values(ServiceKind).map((service) => ({
				service,
				enabled: true,
				type: null,
				source: ServiceSource.Environment,
				error: null,
			})),
		);
		loadUser(UserRole.Admin);
		const connection: OrchardServiceConnection = {
			service: ServiceKind.Mint,
			source: ServiceSource.Environment,
			enabled: true,
			fields: [
				{name: 'host', value: 'mint.internal', hidden: false},
				{name: 'port', value: '8086', hidden: false},
			],
		};
		connectionRequests()[0].flush({data: {service_connections: [connection]}});
		fixture.detectChanges();
		const cards: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('orc-service-config-connection-card'));
		expect(cards.length).toBe(4);
		expect(cards.filter((card) => card.textContent?.includes('mint.internal:8086')).length).toBe(1);
	});

	it('leaves the connections alone for anyone but an admin', () => {
		loadUser(UserRole.Manager);
		expect(connectionRequests().length).toBe(0);
	});

	it('asks for the connections once, however often the user is loaded', () => {
		loadUser(UserRole.Admin);
		expect(connectionRequests().length).toBe(1);
		TestBed.inject(CrewService).clearUserCache();
		fixture.detectChanges();
		loadUser(UserRole.Admin);
		expect(connectionRequests().length).toBe(0);
	});

	it('reports connections that could not be loaded', () => {
		const register = spyOn(TestBed.inject(EventService), 'registerEvent');
		loadUser(UserRole.Admin);
		connectionRequests()[0].flush({
			data: null,
			errors: [{message: 'SettingError', extensions: {code: 10003, details: 'check orchard.db'}}],
		});
		expect(register).toHaveBeenCalledOnceWith(jasmine.objectContaining({type: 'ERROR', message: 'check orchard.db : 10003'}));
	});

	it('gives an order saved with two sections the three it lacks', () => {
		spyOn(TestBed.inject(SettingDeviceService), 'getSettingsAppSettings').and.returnValue({tertiary_nav: ['nav2', 'nav1']});
		fixture = TestBed.createComponent(SettingsSubsectionAppComponent);
		fixture.detectChanges();
		expect(fixture.componentInstance.page_settings()?.tertiary_nav).toEqual(['nav2', 'nav1', 'nav3', 'nav4', 'nav5']);
	});
});
