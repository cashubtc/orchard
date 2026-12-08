/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcIndexSubsectionDashboardModule} from '@client/modules/index/modules/index-subsection-dashboard/index-subsection-dashboard.module';
/* Application Dependencies */
import {BitcoinNetworkInfo} from '@client/modules/bitcoin/classes/bitcoin-network-info.class';
/* Local Dependencies */
import {IndexSubsectionDashboardBitcoinHeaderComponent} from './index-subsection-dashboard-bitcoin-header.component';

describe('IndexSubsectionDashboardBitcoinHeaderComponent', () => {
	let component: IndexSubsectionDashboardBitcoinHeaderComponent;
	let fixture: ComponentFixture<IndexSubsectionDashboardBitcoinHeaderComponent>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcIndexSubsectionDashboardModule],
		}).compileComponents();

		fixture = TestBed.createComponent(IndexSubsectionDashboardBitcoinHeaderComponent);
		component = fixture.componentInstance;

		// set inputs using modern signal-based input API
		fixture.componentRef.setInput('enabled', true);
		fixture.componentRef.setInput('loading', false);
		fixture.componentRef.setInput('network_info', {subversion: 'Satoshi:26.0'} as unknown as BitcoinNetworkInfo);
		fixture.componentRef.setInput('device_desktop', true);

		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});
});
