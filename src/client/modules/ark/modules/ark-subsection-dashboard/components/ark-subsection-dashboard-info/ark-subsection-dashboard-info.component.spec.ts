/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcArkSubsectionDashboardModule} from '@client/modules/ark/modules/ark-subsection-dashboard/ark-subsection-dashboard.module';
import {ArkInfo} from '@client/modules/ark/classes/ark-info.class';
/* Local Dependencies */
import {ArkSubsectionDashboardInfoComponent} from './ark-subsection-dashboard-info.component';

describe('ArkSubsectionDashboardInfoComponent', () => {
	let component: ArkSubsectionDashboardInfoComponent;
	let fixture: ComponentFixture<ArkSubsectionDashboardInfoComponent>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcArkSubsectionDashboardModule],
		}).compileComponents();

		fixture = TestBed.createComponent(ArkSubsectionDashboardInfoComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput(
			'info',
			new ArkInfo({
				network: 'signet',
				server_pubkey: '02a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90',
				round_interval: '30s',
				vtxo_expiry_delta: 144,
				vtxo_exit_delta: 12,
				min_board_amount_sat: 20000,
				required_board_confirmations: 1,
			}),
		);
		fixture.componentRef.setInput('loading', false);
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('shows the network and the VTXO expiry in blocks', () => {
		const text = fixture.nativeElement.textContent;
		expect(text).toContain('signet');
		expect(text).toContain('144 blocks');
		expect(text).toContain('30s');
	});
});
