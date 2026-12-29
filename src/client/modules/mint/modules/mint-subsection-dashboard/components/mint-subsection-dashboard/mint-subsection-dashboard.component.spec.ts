/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {HttpTestingController} from '@angular/common/http/testing';
import {ActivatedRoute} from '@angular/router';
/* Application Dependencies */
import {ConfigService} from '@client/modules/config/services/config.service';
/* Native Dependencies */
import {OrcMintSubsectionDashboardModule} from '@client/modules/mint/modules/mint-subsection-dashboard/mint-subsection-dashboard.module';
/* Local Dependencies */
import {MintSubsectionDashboardComponent} from './mint-subsection-dashboard.component';

describe('MintSubsectionDashboardComponent', () => {
	let component: MintSubsectionDashboardComponent;
	let fixture: ComponentFixture<MintSubsectionDashboardComponent>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcMintSubsectionDashboardModule],
			declarations: [MintSubsectionDashboardComponent],
			providers: [
				{
					provide: ActivatedRoute,
					useValue: {snapshot: {data: {mint_info: null, mint_balances: [], mint_keysets: [], mint_keyset_counts: []}}},
				},
			],
		}).compileComponents();

		fixture = TestBed.createComponent(MintSubsectionDashboardComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('follows the lightning flag while open', () => {
		expect(component.lightning_enabled()).toBeTrue();
		TestBed.inject(ConfigService).loadStatus().subscribe();
		TestBed.inject(HttpTestingController)
			.expectOne((req) => String(req.body?.query).includes('service_status'))
			.flush({data: {service_status: []}});
		expect(component.lightning_enabled()).toBeFalse();
	});
});
