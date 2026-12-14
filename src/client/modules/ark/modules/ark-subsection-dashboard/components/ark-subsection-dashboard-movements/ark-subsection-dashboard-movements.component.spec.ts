/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcArkSubsectionDashboardModule} from '@client/modules/ark/modules/ark-subsection-dashboard/ark-subsection-dashboard.module';
import {ArkMovement} from '@client/modules/ark/classes/ark-movement.class';
/* Local Dependencies */
import {ArkSubsectionDashboardMovementsComponent} from './ark-subsection-dashboard-movements.component';

describe('ArkSubsectionDashboardMovementsComponent', () => {
	let component: ArkSubsectionDashboardMovementsComponent;
	let fixture: ComponentFixture<ArkSubsectionDashboardMovementsComponent>;

	const movement = (id: number, subsystem: string, effective_balance_sat: number, created_at: number, status = 'successful') =>
		new ArkMovement({
			id,
			status,
			subsystem,
			kind: 'x',
			intended_balance_sat: effective_balance_sat,
			effective_balance_sat,
			offchain_fee_sat: 0,
			sent_to: [],
			received_on: [],
			input_vtxo_count: 0,
			output_vtxo_count: 0,
			created_at,
			completed_at: null,
		});

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcArkSubsectionDashboardModule],
		}).compileComponents();

		fixture = TestBed.createComponent(ArkSubsectionDashboardMovementsComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('movements', []);
		fixture.componentRef.setInput('loading', false);
		fixture.componentRef.setInput('include_refresh', true);
		fixture.componentRef.setInput('device_type', 'desktop');
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('says there are no movements yet when the wallet is new', () => {
		expect(fixture.nativeElement.textContent).toContain('No movements yet');
	});

	it('orders rows newest first and splits the amount into size and direction', () => {
		fixture.componentRef.setInput('movements', [
			movement(1, 'bark.lightning_receive', 1000, 100),
			movement(2, 'bark.lightning_send', -400, 200, 'pending'),
		]);
		const rows = component.rows();
		expect(rows.map((row) => row.id)).toEqual([2, 1]);
		expect(rows[0]).toEqual(
			jasmine.objectContaining({label: 'Lightning send', amount: 400, incoming: false, status_class: 'label-intermediate'}),
		);
		expect(rows[1]).toEqual(
			jasmine.objectContaining({label: 'Lightning receive', amount: 1000, incoming: true, status_class: 'label-success'}),
		);
	});

	it('asks for refreshes to be hidden when the toggle is turned off', () => {
		const emitted: boolean[] = [];
		component.include_refresh_change.subscribe((value) => emitted.push(value));
		fixture.nativeElement.querySelector('mat-slide-toggle button').click();
		expect(emitted).toEqual([false]);
	});
});
