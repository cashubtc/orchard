/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcFormModule} from '@client/modules/form/form.module';
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';
/* Local Dependencies */
import {FormPanelLayoutComponent} from './form-panel-layout.component';

describe('FormPanelLayoutComponent', () => {
	let component: FormPanelLayoutComponent;
	let fixture: ComponentFixture<FormPanelLayoutComponent>;
	let panel_ref: {close: jasmine.Spy};

	const button = (label: string): HTMLButtonElement | null => fixture.nativeElement.querySelector(`button[aria-label="${label}"]`);

	beforeEach(async () => {
		panel_ref = {close: jasmine.createSpy('close')};
		await TestBed.configureTestingModule({
			imports: [OrcFormModule],
			providers: [{provide: FormPanelRef, useValue: panel_ref}],
		}).compileComponents();

		fixture = TestBed.createComponent(FormPanelLayoutComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('title', 'Receive');
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('shows the title and closes the panel', () => {
		expect(fixture.nativeElement.textContent).toContain('Receive');
		button('Close')!.click();
		expect(panel_ref.close).toHaveBeenCalled();
	});

	it('offers back only when asked, emitting it', () => {
		expect(button('Back')).toBeNull();
		const back = jasmine.createSpy('back');
		component.back.subscribe(back);
		fixture.componentRef.setInput('can_back', true);
		fixture.detectChanges();

		button('Back')!.click();
		expect(back).toHaveBeenCalled();
	});

	it('drops the footer when asked', () => {
		expect(fixture.nativeElement.querySelector('.orc-form-panel-footer')).not.toBeNull();
		fixture.componentRef.setInput('footer', false);
		fixture.detectChanges();

		expect(fixture.nativeElement.querySelector('.orc-form-panel-footer')).toBeNull();
	});
});
