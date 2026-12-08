/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcEcashGeneralModule} from '@client/modules/ecash/modules/ecash-general/ecash-general.module';
/* Local Dependencies */
import {EcashGeneralMaxButtonComponent} from './ecash-general-max-button.component';

describe('EcashGeneralMaxButtonComponent', () => {
	let component: EcashGeneralMaxButtonComponent;
	let fixture: ComponentFixture<EcashGeneralMaxButtonComponent>;

	const button = (): HTMLButtonElement => fixture.nativeElement.querySelector('button');

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcEcashGeneralModule],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashGeneralMaxButtonComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('asks for the most when pressed', () => {
		const max = jasmine.createSpy('max');
		component.max.subscribe(max);
		expect(button().textContent).toContain('Max');

		button().click();
		expect(max).toHaveBeenCalled();
	});

	it('spins in place of its label and holds still while the most is being found', () => {
		fixture.componentRef.setInput('busy', true);
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('mat-spinner')).not.toBeNull();
		expect(button().textContent).not.toContain('Max');
		expect(button().disabled).toBeTrue();
	});

	it('holds still while disabled', () => {
		fixture.componentRef.setInput('disabled', true);
		fixture.detectChanges();
		expect(button().disabled).toBeTrue();
	});
});
