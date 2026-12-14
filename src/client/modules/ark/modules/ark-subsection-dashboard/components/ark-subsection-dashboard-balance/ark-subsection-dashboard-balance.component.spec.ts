/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcArkSubsectionDashboardModule} from '@client/modules/ark/modules/ark-subsection-dashboard/ark-subsection-dashboard.module';
import {ArkBalance} from '@client/modules/ark/classes/ark-balance.class';
/* Local Dependencies */
import {ArkSubsectionDashboardBalanceComponent} from './ark-subsection-dashboard-balance.component';

describe('ArkSubsectionDashboardBalanceComponent', () => {
	let component: ArkSubsectionDashboardBalanceComponent;
	let fixture: ComponentFixture<ArkSubsectionDashboardBalanceComponent>;

	const balance = (overrides: Partial<ArkBalance> = {}): ArkBalance =>
		new ArkBalance({
			spendable_sat: 0,
			pending_lightning_send_sat: 0,
			claimable_lightning_receive_sat: 0,
			pending_in_round_sat: 0,
			pending_board_sat: 0,
			pending_exit_sat: 0,
			onchain_total_sat: 0,
			onchain_confirmed_sat: 0,
			...overrides,
		});

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcArkSubsectionDashboardModule],
		}).compileComponents();

		fixture = TestBed.createComponent(ArkSubsectionDashboardBalanceComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('balance', balance());
		fixture.componentRef.setInput('loading', false);
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('says nothing is pending for an idle wallet', () => {
		expect(component.pending_lines()).toEqual([]);
		expect(fixture.nativeElement.textContent).toContain('Nothing pending');
	});

	it('lists only the pending amounts that hold funds', () => {
		fixture.componentRef.setInput('balance', balance({pending_board_sat: 20000, pending_in_round_sat: 500}));
		expect(component.pending_lines()).toEqual([
			{label: 'In a round', amount: 500},
			{label: 'Boarding', amount: 20000},
		]);
	});

	it('shows unconfirmed on-chain funds apart', () => {
		fixture.componentRef.setInput('balance', balance({onchain_total_sat: 3000, onchain_confirmed_sat: 1000}));
		fixture.detectChanges();
		expect(fixture.nativeElement.textContent).toContain('Unconfirmed');
	});
});
