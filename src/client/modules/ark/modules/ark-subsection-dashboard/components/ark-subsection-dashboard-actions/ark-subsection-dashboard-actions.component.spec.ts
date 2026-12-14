/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcArkSubsectionDashboardModule} from '@client/modules/ark/modules/ark-subsection-dashboard/ark-subsection-dashboard.module';
import {ArkBalance} from '@client/modules/ark/classes/ark-balance.class';
import {ArkAction} from '@client/modules/ark/types/ark.types';
/* Local Dependencies */
import {ArkSubsectionDashboardActionsComponent} from './ark-subsection-dashboard-actions.component';

describe('ArkSubsectionDashboardActionsComponent', () => {
	let component: ArkSubsectionDashboardActionsComponent;
	let fixture: ComponentFixture<ArkSubsectionDashboardActionsComponent>;

	const balance = (spendable_sat: number): ArkBalance =>
		new ArkBalance({
			spendable_sat,
			pending_lightning_send_sat: 0,
			claimable_lightning_receive_sat: 0,
			pending_in_round_sat: 0,
			pending_board_sat: 0,
			pending_exit_sat: 0,
			onchain_total_sat: 0,
			onchain_confirmed_sat: 0,
		});

	const button = (action: ArkAction): HTMLButtonElement => fixture.nativeElement.querySelector(`button[data-action="${action}"]`);

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcArkSubsectionDashboardModule],
		}).compileComponents();

		fixture = TestBed.createComponent(ArkSubsectionDashboardActionsComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('balance', balance(0));
		fixture.componentRef.setInput('device_type', 'desktop');
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('holds back spending actions while nothing is spendable, but keeps receive and board', () => {
		expect(button('receive').disabled).toBeFalse();
		expect(button('board').disabled).toBeFalse();
		expect(button('pay').disabled).toBeTrue();
		expect(button('send').disabled).toBeTrue();
		expect(button('offboard').disabled).toBeTrue();
	});

	it('emits the action clicked', () => {
		fixture.componentRef.setInput('balance', balance(5000));
		fixture.detectChanges();
		const emitted: ArkAction[] = [];
		component.action.subscribe((action) => emitted.push(action));
		button('pay').click();
		expect(emitted).toEqual(['pay']);
	});
});
