/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcEcashGeneralModule} from '@client/modules/ecash/modules/ecash-general/ecash-general.module';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
/* Shared Dependencies */
import {WalletOperationState, WalletOperationType} from '@shared/generated.types';
/* Local Dependencies */
import {EcashGeneralReceivedComponent} from './ecash-general-received.component';

describe('EcashGeneralReceivedComponent', () => {
	let component: EcashGeneralReceivedComponent;
	let fixture: ComponentFixture<EcashGeneralReceivedComponent>;

	const received = new EcashOperation({
		id: 'op-1',
		mint_id: 'kelp',
		type: WalletOperationType.Receive,
		state: WalletOperationState.Finalized,
		unit: 'sat',
		amount: 4999,
		created_at: 0,
		updated_at: 0,
	});
	const reclaimed = (claimed: number): EcashOperation =>
		new EcashOperation({
			...received,
			type: WalletOperationType.Send,
			state: WalletOperationState.Reclaimed,
			amount: 2100,
			reclaimed: 2100 - claimed,
			claimed,
		});
	const text = (): string => fixture.nativeElement.textContent.replace(/\s+/g, ' ');

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcEcashGeneralModule],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashGeneralReceivedComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('operation', received);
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
		fixture.componentRef.setInput('operation', reclaimed(0));
		fixture.detectChanges();
		expect(text()).toContain('Reclaimed');
		expect(text()).toContain('2,100');
		expect(text()).toContain('Balance at this mint');
		expect(fixture.nativeElement.querySelector('p')).toBeNull();
	});

	it('splits a partial reclaim into what was claimed first and what came back', () => {
		fixture.componentRef.setInput('operation', reclaimed(500));
		fixture.detectChanges();
		expect(text()).toContain('Partly reclaimed');
		expect(text()).toContain('Already claimed');
		expect(text()).toContain('Back in your wallet');
		expect(text()).toContain('1,600');
		expect(text()).not.toContain('Balance at this mint');
		expect(text()).toContain('Someone claimed part of this token first.');
	});
});
