/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcEcashSubsectionWalletModule} from '@client/modules/ecash/modules/ecash-subsection-wallet/ecash-subsection-wallet.module';
/* Local Dependencies */
import {EcashSubsectionWalletMintHeaderComponent} from './ecash-subsection-wallet-mint-header.component';

describe('EcashSubsectionWalletMintHeaderComponent', () => {
	let component: EcashSubsectionWalletMintHeaderComponent;
	let fixture: ComponentFixture<EcashSubsectionWalletMintHeaderComponent>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcEcashSubsectionWalletModule],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashSubsectionWalletMintHeaderComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('name', 'Cedar Mint');
		fixture.componentRef.setInput('subtitle', 'mint.cedar.example');
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
		expect(fixture.nativeElement.textContent).toContain('Cedar Mint');
	});

	it('marks the mint Orchard runs in its subtitle', () => {
		const text = (): string => fixture.nativeElement.textContent.replace(/\s+/g, ' ');
		expect(text()).not.toContain('Your Orchard mint');
		fixture.componentRef.setInput('is_orchard', true);
		fixture.detectChanges();
		expect(text()).toContain('mint.cedar.example · Your Orchard mint');
	});

	it('leaves the Orchard mark to the icon ring when asked', () => {
		fixture.componentRef.setInput('is_orchard', true);
		fixture.componentRef.setInput('orchard_label', false);
		fixture.detectChanges();
		expect(fixture.nativeElement.textContent).not.toContain('Your Orchard mint');
	});

	it('flags a mint without a public URL in amber', () => {
		fixture.componentRef.setInput('subtitle', null);
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('.orc-status-warning-color')?.textContent).toBe('No public URL');
	});
});
