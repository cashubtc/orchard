/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcEcashSubsectionWalletModule} from '@client/modules/ecash/modules/ecash-subsection-wallet/ecash-subsection-wallet.module';
import {EcashReceived} from '@client/modules/ecash/modules/ecash-subsection-wallet/types/ecash-subsection-wallet.types';
/* Local Dependencies */
import {EcashSubsectionWalletReceivedComponent} from './ecash-subsection-wallet-received.component';

describe('EcashSubsectionWalletReceivedComponent', () => {
	let component: EcashSubsectionWalletReceivedComponent;
	let fixture: ComponentFixture<EcashSubsectionWalletReceivedComponent>;

	const received: EcashReceived = {amount: 4999, unit: 'sat', reclaim: null};
	const reclaimed = (claimed: number): EcashReceived => ({amount: 2100 - claimed, unit: 'sat', reclaim: {token: 2100, claimed}});
	const text = (): string => fixture.nativeElement.textContent.replace(/\s+/g, ' ');

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcEcashSubsectionWalletModule],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashSubsectionWalletReceivedComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('received', received);
		fixture.componentRef.setInput('mint_name', 'Kelp Mint');
		fixture.componentRef.setInput('balance', 14500);
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('says what was received, with the balance at the mint', () => {
		expect(text()).toContain('Received');
		expect(text()).toContain('4,999');
		expect(text()).toContain('Balance at this mint');
	});

	it('says all of a reclaimed token came back, with no note', () => {
		fixture.componentRef.setInput('received', reclaimed(0));
		fixture.detectChanges();
		expect(text()).toContain('Reclaimed');
		expect(text()).toContain('2,100');
		expect(text()).toContain('Balance at this mint');
		expect(fixture.nativeElement.querySelector('p')).toBeNull();
	});

	it('splits a partial reclaim into what was claimed first and what came back', () => {
		fixture.componentRef.setInput('received', reclaimed(500));
		fixture.detectChanges();
		expect(text()).toContain('Partly reclaimed');
		expect(text()).toContain('Already claimed');
		expect(text()).toContain('Back in your wallet');
		expect(text()).toContain('1,600');
		expect(text()).not.toContain('Balance at this mint');
		expect(text()).toContain('Someone claimed part of this token first.');
	});
});
