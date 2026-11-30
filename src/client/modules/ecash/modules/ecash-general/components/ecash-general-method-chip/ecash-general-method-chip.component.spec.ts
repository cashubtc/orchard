/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcEcashGeneralModule} from '@client/modules/ecash/modules/ecash-general/ecash-general.module';
/* Local Dependencies */
import {EcashGeneralMethodChipComponent} from './ecash-general-method-chip.component';

describe('EcashGeneralMethodChipComponent', () => {
	let component: EcashGeneralMethodChipComponent;
	let fixture: ComponentFixture<EcashGeneralMethodChipComponent>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcEcashGeneralModule],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashGeneralMethodChipComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('method', 'ecash');
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it("shows the method's label and title, or that it was detected", () => {
		expect(fixture.nativeElement.textContent).toContain('ECASH');
		expect(fixture.nativeElement.textContent).toContain('Token');
		fixture.componentRef.setInput('detected', true);
		fixture.detectChanges();

		expect(fixture.nativeElement.textContent).toContain('Detected');
	});

	it('emits open when picked', () => {
		const open = jasmine.createSpy('open');
		component.open.subscribe(open);
		fixture.nativeElement.querySelector('button').click();
		expect(open).toHaveBeenCalled();
	});
});
