/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {FormGroup, FormControl} from '@angular/forms';
/* Vendor Dependencies */
import {of} from 'rxjs';
/* Application Dependencies */
import {FormPanelService} from '@client/modules/form/services/form-panel/form-panel.service';
/* Native Dependencies */
import {OrcSettingsSubsectionAppModule} from '@client/modules/settings/modules/settings-subsection-app/settings-subsection-app.module';
/* Local Dependencies */
import {SettingsSubsectionAppAiComponent} from './settings-subsection-app-ai.component';

describe('SettingsSubsectionAppAiComponent', () => {
	let component: SettingsSubsectionAppAiComponent;
	let fixture: ComponentFixture<SettingsSubsectionAppAiComponent>;
	let form_panel_service: {open: jasmine.Spy};

	beforeEach(async () => {
		form_panel_service = {open: jasmine.createSpy('open').and.returnValue({afterClosed: () => of(undefined)})};
		await TestBed.configureTestingModule({
			imports: [OrcSettingsSubsectionAppModule],
			providers: [{provide: FormPanelService, useValue: form_panel_service}],
		}).compileComponents();

		fixture = TestBed.createComponent(SettingsSubsectionAppAiComponent);
		component = fixture.componentInstance;

		fixture.componentRef.setInput('ai_enabled', false);
		const mock_form_group_ai = new FormGroup({
			ollama_api: new FormControl(''),
			openrouter_key: new FormControl(''),
		});
		const mock_form_group_messaging = new FormGroup({
			telegram_bot_token: new FormControl(''),
		});

		fixture.componentRef.setInput('form_group_ai', mock_form_group_ai);
		fixture.componentRef.setInput('form_group_messaging', mock_form_group_messaging);
		fixture.componentRef.setInput('device_type', 'desktop');

		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('opens a new agent job without an agent', () => {
		component.onOpenAgentSettings({id: 'new'}, 'jobcreate');
		const [, {data}] = form_panel_service.open.calls.mostRecent().args;
		expect(data.agent).toBeNull();
	});
});
