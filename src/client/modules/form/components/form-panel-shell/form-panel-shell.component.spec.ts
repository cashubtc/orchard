/* Core Dependencies */
import {ChangeDetectionStrategy, Component, inject} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcFormModule} from '@client/modules/form/form.module';
import {FORM_PANEL_COMPONENT} from '@client/modules/form/services/form-panel/form-panel.types';
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';
/* Local Dependencies */
import {FormPanelShellComponent} from './form-panel-shell.component';

@Component({selector: 'orc-test-panel', template: 'Panel', changeDetection: ChangeDetectionStrategy.OnPush})
class TestPanelComponent {
	public readonly motion = inject(FormPanelMotionService);
}

describe('FormPanelShellComponent', () => {
	let fixture: ComponentFixture<FormPanelShellComponent>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcFormModule],
			providers: [{provide: FORM_PANEL_COMPONENT, useValue: TestPanelComponent}],
		}).compileComponents();

		fixture = TestBed.createComponent(FormPanelShellComponent);
		fixture.detectChanges();
	});

	it('shows the panel with its motion in reach, and carries the direction it moves in', () => {
		expect(fixture.nativeElement.textContent).toContain('Panel');
		const motion = fixture.componentInstance.motion;
		motion.go('forward', () => undefined);
		fixture.detectChanges();
		expect(fixture.nativeElement.getAttribute('data-nav')).toBe('forward');
	});
});
