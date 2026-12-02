/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcFormModule} from '@client/modules/form/form.module';
/* Local Dependencies */
import {FormPanelPickerOptionComponent} from './form-panel-picker-option.component';

describe('FormPanelPickerOptionComponent', () => {
	let component: FormPanelPickerOptionComponent;
	let fixture: ComponentFixture<FormPanelPickerOptionComponent>;
	let picked: jasmine.Spy;

	const row = (): HTMLButtonElement => fixture.nativeElement.querySelector('[role="radio"]');

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcFormModule],
		}).compileComponents();

		fixture = TestBed.createComponent(FormPanelPickerOptionComponent);
		component = fixture.componentInstance;
		picked = jasmine.createSpy('pick');
		component.pick.subscribe(picked);
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('is checked and focused first when selected, and picks on a tap', () => {
		fixture.componentRef.setInput('selected', true);
		fixture.detectChanges();
		expect(row().getAttribute('aria-checked')).toBe('true');
		expect(row().hasAttribute('cdkFocusInitial')).toBeTrue();

		row().click();
		expect(picked).toHaveBeenCalled();
	});

	it('ignores a tap on a row that cannot be used', () => {
		fixture.componentRef.setInput('disabled', true);
		fixture.detectChanges();
		expect(row().getAttribute('aria-disabled')).toBe('true');

		row().click();
		expect(picked).not.toHaveBeenCalled();
	});
});
