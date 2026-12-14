/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Vendor Dependencies */
import {BehaviorSubject, Subject, of, throwError} from 'rxjs';
/* Application Dependencies */
import {CrewService} from '@client/modules/crew/services/crew/crew.service';
import {FormPanelService} from '@client/modules/form/services/form-panel';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
/* Native Dependencies */
import {OrcArkSubsectionDashboardModule} from '@client/modules/ark/modules/ark-subsection-dashboard/ark-subsection-dashboard.module';
import {ArkService} from '@client/modules/ark/services/ark/ark.service';
import {ArkBalance} from '@client/modules/ark/classes/ark-balance.class';
import {ArkActionResult} from '@client/modules/ark/types/ark.types';
/* Local Dependencies */
import {ArkSubsectionDashboardComponent} from './ark-subsection-dashboard.component';

describe('ArkSubsectionDashboardComponent', () => {
	let component: ArkSubsectionDashboardComponent;
	let fixture: ComponentFixture<ArkSubsectionDashboardComponent>;
	let ark_service: {[method: string]: jasmine.Spy};
	let user: BehaviorSubject<{is_admin: boolean} | null>;
	let panel_closed: Subject<ArkActionResult | undefined>;
	let form_panel: {open: jasmine.Spy};

	const balance = new ArkBalance({
		spendable_sat: 0,
		pending_lightning_send_sat: 0,
		claimable_lightning_receive_sat: 0,
		pending_in_round_sat: 0,
		pending_board_sat: 0,
		pending_exit_sat: 0,
		onchain_total_sat: 0,
		onchain_confirmed_sat: 0,
	});

	beforeEach(async () => {
		ark_service = {
			loadArkInfo: jasmine.createSpy('loadArkInfo').and.returnValue(of(null)),
			loadArkBalance: jasmine.createSpy('loadArkBalance').and.returnValue(of(balance)),
			loadArkMovements: jasmine.createSpy('loadArkMovements').and.returnValue(of([])),
			loadArkVtxos: jasmine.createSpy('loadArkVtxos').and.returnValue(of([])),
		};
		user = new BehaviorSubject<{is_admin: boolean} | null>({is_admin: true});
		panel_closed = new Subject<ArkActionResult | undefined>();
		form_panel = {open: jasmine.createSpy('open').and.returnValue({afterClosed: () => panel_closed})};

		await TestBed.configureTestingModule({
			imports: [OrcArkSubsectionDashboardModule],
			providers: [
				{provide: ArkService, useValue: ark_service},
				{provide: CrewService, useValue: {user$: user}},
				{provide: FormPanelService, useValue: form_panel},
			],
		}).compileComponents();

		fixture = TestBed.createComponent(ArkSubsectionDashboardComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('loads movements with refreshes by default and reloads them without when toggled', () => {
		expect(ark_service['loadArkMovements']).toHaveBeenCalledWith(true);
		component.onIncludeRefresh(false);
		expect(ark_service['loadArkMovements']).toHaveBeenCalledWith(false);
	});

	it('shows the actions to admins only', () => {
		expect(fixture.nativeElement.querySelector('orc-ark-subsection-dashboard-actions')).not.toBeNull();
		user.next({is_admin: false});
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('orc-ark-subsection-dashboard-actions')).toBeNull();
	});

	it('does not open action panels for non-admins', () => {
		user.next({is_admin: false});
		component.onAction('pay');
		expect(form_panel.open).not.toHaveBeenCalled();
	});

	it('reloads the wallet once an action is accepted', () => {
		component.onAction('receive');
		expect(form_panel.open).toHaveBeenCalled();
		ark_service['loadArkBalance'].calls.reset();
		panel_closed.next(undefined);
		expect(ark_service['loadArkBalance']).not.toHaveBeenCalled();
		panel_closed.next({action: 'receive', value: 'lntbs1'});
		expect(ark_service['loadArkBalance']).toHaveBeenCalled();
	});

	it('shows one error card when the wallet is unreachable', async () => {
		const errors = new OrchardErrors([{message: 'ArkRpcConnectionError', extensions: {code: 130001}}]);
		ark_service['loadArkBalance'].and.returnValue(throwError(() => errors));
		ark_service['loadArkVtxos'].and.returnValue(throwError(() => errors));
		fixture = TestBed.createComponent(ArkSubsectionDashboardComponent);
		fixture.detectChanges();
		expect(fixture.componentInstance.errors().length).toBe(1);
		expect(fixture.nativeElement.querySelectorAll('orc-error-resolve').length).toBe(1);
	});
});
