/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {HttpTestingController} from '@angular/common/http/testing';
import {Router, provideRouter} from '@angular/router';
/* Application Dependencies */
import {ConfigService} from '@client/modules/config/services/config.service';
/* Native Dependencies */
import {OrcIndexSubsectionDashboardModule} from '@client/modules/index/modules/index-subsection-dashboard/index-subsection-dashboard.module';
/* Local Dependencies */
import {IndexSubsectionDashboardComponent} from './index-subsection-dashboard.component';

describe('IndexSubsectionDashboardComponent', () => {
	let component: IndexSubsectionDashboardComponent;
	let fixture: ComponentFixture<IndexSubsectionDashboardComponent>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcIndexSubsectionDashboardModule],
			providers: [provideRouter([])],
		}).compileComponents();

		fixture = TestBed.createComponent(IndexSubsectionDashboardComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('shows a service as disabled once its flag turns off', () => {
		const services = ['bitcoin', 'lightning', 'mint'];
		const isDisabled = (service: string): boolean =>
			fixture.nativeElement.querySelector(`orc-index-subsection-dashboard-${service}-disabled`) !== null;
		expect(services.filter(isDisabled)).toEqual([]);
		TestBed.inject(ConfigService).loadStatus().subscribe();
		TestBed.inject(HttpTestingController)
			.expectOne((req) => String(req.body?.query).includes('service_status'))
			.flush({data: {service_status: []}});
		fixture.detectChanges();
		expect(services.filter(isDisabled)).toEqual(services);
	});

	it('goes to the wallet page with what the ecash section asked it to open', () => {
		const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
		component.onEcashOpen({open: 'send', unit: 'usd'});
		expect(navigate).toHaveBeenCalledWith(['/ecash'], {state: {ecash: {open: 'send', unit: 'usd'}}});
	});
});
