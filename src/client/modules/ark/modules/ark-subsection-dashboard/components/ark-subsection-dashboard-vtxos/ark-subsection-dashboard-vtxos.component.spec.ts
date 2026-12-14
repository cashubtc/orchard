/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcArkSubsectionDashboardModule} from '@client/modules/ark/modules/ark-subsection-dashboard/ark-subsection-dashboard.module';
import {ArkVtxo} from '@client/modules/ark/classes/ark-vtxo.class';
/* Local Dependencies */
import {ArkSubsectionDashboardVtxosComponent} from './ark-subsection-dashboard-vtxos.component';

describe('ArkSubsectionDashboardVtxosComponent', () => {
	let component: ArkSubsectionDashboardVtxosComponent;
	let fixture: ComponentFixture<ArkSubsectionDashboardVtxosComponent>;

	const vtxo = (id: string, expiry_height: number) =>
		new ArkVtxo({id, amount_sat: 1000, expiry_height, exit_depth: 2, state: 'Spendable', policy_type: 'pubkey'});

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcArkSubsectionDashboardModule],
		}).compileComponents();

		fixture = TestBed.createComponent(ArkSubsectionDashboardVtxosComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('vtxos', []);
		fixture.componentRef.setInput('loading', false);
		fixture.componentRef.setInput('device_type', 'desktop');
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('says no VTXOs are held for an empty wallet', () => {
		expect(fixture.nativeElement.textContent).toContain('No VTXOs held');
	});

	it('lists VTXOs soonest expiry first', () => {
		fixture.componentRef.setInput('vtxos', [vtxo('b:0', 900), vtxo('a:0', 800)]);
		fixture.detectChanges();
		expect(component.rows().map((row) => row.id)).toEqual(['a:0', 'b:0']);
		expect(fixture.nativeElement.querySelectorAll('tr.mat-mdc-row').length).toBe(2);
	});
});
