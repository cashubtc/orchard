/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcEcashSubsectionWalletModule} from '@client/modules/ecash/modules/ecash-subsection-wallet/ecash-subsection-wallet.module';
/* Local Dependencies */
import {EcashSubsectionWalletMemoToggleComponent} from './ecash-subsection-wallet-memo-toggle.component';

describe('EcashSubsectionWalletMemoToggleComponent', () => {
	let component: EcashSubsectionWalletMemoToggleComponent;
	let fixture: ComponentFixture<EcashSubsectionWalletMemoToggleComponent>;

	const button = (): HTMLButtonElement => fixture.nativeElement.querySelector('button');
	const dot = (): Element | null => fixture.nativeElement.querySelector('.ecash-memo-toggle-dot');

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcEcashSubsectionWalletModule],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashSubsectionWalletMemoToggleComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('says whether the memo is open, and toggles it', () => {
		const toggle = jasmine.createSpy('toggle');
		component.toggle.subscribe(toggle);
		expect(button().getAttribute('aria-pressed')).toBe('false');

		fixture.componentRef.setInput('open', true);
		fixture.detectChanges();
		expect(button().getAttribute('aria-pressed')).toBe('true');

		button().click();
		expect(toggle).toHaveBeenCalled();
	});

	it('marks a written memo while it is folded away', () => {
		fixture.componentRef.setInput('written', true);
		fixture.detectChanges();
		expect(dot()).not.toBeNull();

		fixture.componentRef.setInput('open', true);
		fixture.detectChanges();
		expect(dot()).toBeNull();
	});
});
