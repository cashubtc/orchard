/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {FormControl} from '@angular/forms';
/* Native Dependencies */
import {OrcEcashSubsectionWalletModule} from '@client/modules/ecash/modules/ecash-subsection-wallet/ecash-subsection-wallet.module';
/* Local Dependencies */
import {EcashSubsectionWalletMemoFieldComponent} from './ecash-subsection-wallet-memo-field.component';

describe('EcashSubsectionWalletMemoFieldComponent', () => {
	let component: EcashSubsectionWalletMemoFieldComponent;
	let fixture: ComponentFixture<EcashSubsectionWalletMemoFieldComponent>;
	let control: FormControl<string | null>;

	const textarea = (): HTMLTextAreaElement => fixture.nativeElement.querySelector('textarea');

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcEcashSubsectionWalletModule],
		}).compileComponents();

		control = new FormControl<string>('');
		fixture = TestBed.createComponent(EcashSubsectionWalletMemoFieldComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('control', control);
		fixture.componentRef.setInput('label', 'Memo (optional)');
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('writes into the memo, and takes the caret when asked', () => {
		expect(fixture.nativeElement.textContent).toContain('Memo (optional)');
		textarea().value = 'Coffee';
		textarea().dispatchEvent(new Event('input'));
		expect(control.value).toBe('Coffee');

		component.focus();
		expect(document.activeElement).toBe(textarea());
	});

	it('clears the memo back to where it started', () => {
		control.setValue('Coffee');
		component.onCancel(new Event('click'));
		expect(control.value).toBeNull();
	});

	it('offers its help only when it has some', () => {
		expect(fixture.nativeElement.querySelector('orc-form-help-text')).toBeNull();
		fixture.componentRef.setInput('help', 'A note kept with this issue');
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('orc-form-help-text').textContent).toContain('A note kept with this issue');
	});
});
