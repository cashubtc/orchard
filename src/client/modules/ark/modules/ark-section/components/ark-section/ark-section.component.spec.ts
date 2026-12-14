/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
/* Application Dependencies */
import {NavService} from '@client/modules/nav/services/nav/nav.service';
import {FormPanelService} from '@client/modules/form/services/form-panel';
/* Native Dependencies */
import {OrcArkSectionModule} from '@client/modules/ark/modules/ark-section/ark-section.module';
/* Local Dependencies */
import {ArkSectionComponent} from './ark-section.component';

describe('ArkSectionComponent', () => {
	let component: ArkSectionComponent;
	let fixture: ComponentFixture<ArkSectionComponent>;
	let register_container: jasmine.Spy;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcArkSectionModule],
			providers: [provideRouter([])],
		}).compileComponents();

		register_container = spyOn(TestBed.inject(FormPanelService), 'registerContainer').and.callThrough();
		fixture = TestBed.createComponent(ArkSectionComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('should source menu items from the nav service', () => {
		expect(component.menu_items).toEqual(TestBed.inject(NavService).getMenuItems('ark'));
	});

	it('should show the wallet implementation from config', () => {
		expect(component.implementation).toBe('bark');
	});

	it('should open form panels in a bottom sheet only on mobile', () => {
		const [, {sheet}] = register_container.calls.mostRecent().args;
		component.device_type.set('desktop');
		expect(sheet()).toBeFalse();
		component.device_type.set('mobile');
		expect(sheet()).toBeTrue();
	});
});
