/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {HttpTestingController} from '@angular/common/http/testing';
/* Application Dependencies */
import {ConfigService} from '@client/modules/config/services/config.service';
/* Native Dependencies */
import {OrcSettingsSubsectionAppModule} from '@client/modules/settings/modules/settings-subsection-app/settings-subsection-app.module';
/* Local Dependencies */
import {SettingsSubsectionAppComponent} from './settings-subsection-app.component';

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

	it('follows the service flags while open', () => {
		expect(component.bitcoin_enabled()).toBeTrue();
		TestBed.inject(ConfigService).loadStatus().subscribe();
		TestBed.inject(HttpTestingController)
			.expectOne((req) => String(req.body?.query).includes('service_status'))
			.flush({data: {service_status: []}});
		expect(component.bitcoin_enabled()).toBeFalse();
		expect(component.config().lightning.enabled).toBeFalse();
	});
});
