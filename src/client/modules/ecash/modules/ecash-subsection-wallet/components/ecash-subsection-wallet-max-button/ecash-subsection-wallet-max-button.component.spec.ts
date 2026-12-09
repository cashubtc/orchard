/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcEcashSubsectionWalletModule} from '@client/modules/ecash/modules/ecash-subsection-wallet/ecash-subsection-wallet.module';
/* Local Dependencies */
import {EcashSubsectionWalletMaxButtonComponent} from './ecash-subsection-wallet-max-button.component';

describe('EcashSubsectionWalletMaxButtonComponent', () => {
	let component: EcashSubsectionWalletMaxButtonComponent;
	let fixture: ComponentFixture<EcashSubsectionWalletMaxButtonComponent>;

	const button = (): HTMLButtonElement => fixture.nativeElement.querySelector('button');

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcEcashSubsectionWalletModule],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashSubsectionWalletMaxButtonComponent);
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
