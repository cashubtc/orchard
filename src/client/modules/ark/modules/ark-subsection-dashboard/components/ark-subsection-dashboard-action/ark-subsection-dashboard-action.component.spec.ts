/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Vendor Dependencies */
import {Subject, of, throwError} from 'rxjs';
/* Application Dependencies */
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';
import {FORM_PANEL_DATA} from '@client/modules/form/services/form-panel/form-panel.types';
import {EventService} from '@client/modules/event/services/event/event.service';
import {EventData} from '@client/modules/event/classes/event-data.class';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
/* Native Dependencies */
import {OrcArkSubsectionDashboardModule} from '@client/modules/ark/modules/ark-subsection-dashboard/ark-subsection-dashboard.module';
import {ArkService} from '@client/modules/ark/services/ark/ark.service';
import {ArkAction} from '@client/modules/ark/types/ark.types';
import {ArkBalance} from '@client/modules/ark/classes/ark-balance.class';
/* Local Dependencies */
import {ArkSubsectionDashboardActionComponent} from './ark-subsection-dashboard-action.component';

describe('ArkSubsectionDashboardActionComponent', () => {
	let component: ArkSubsectionDashboardActionComponent;
	let fixture: ComponentFixture<ArkSubsectionDashboardActionComponent>;
	let ark_service: {[method: string]: jasmine.Spy};
	let event_service: {registerEvent: jasmine.Spy; getActiveEvent: () => Subject<EventData | null>};
	let panel_ref: {close: jasmine.Spy; setResult: jasmine.Spy};

	const configure = async (action: ArkAction, balance: ArkBalance | null = null) => {
		ark_service = {
			createLightningInvoice: jasmine.createSpy('createLightningInvoice').and.returnValue(of('lntbs1invoice')),
			payLightning: jasmine.createSpy('payLightning').and.returnValue(of({message: 'paid', payment_hash: 'ab'})),
			board: jasmine.createSpy('board').and.returnValue(of({amount_sat: 25000, movement_id: 4, funding_txid: 'f00d'})),
			sendOnchain: jasmine.createSpy('sendOnchain').and.returnValue(of('beef')),
			offboardAll: jasmine.createSpy('offboardAll').and.returnValue(of('cafe')),
			createOnchainAddress: jasmine.createSpy('createOnchainAddress').and.returnValue(of('tb1qboardaddress')),
		};
		event_service = {registerEvent: jasmine.createSpy('registerEvent'), getActiveEvent: () => new Subject<EventData | null>()};
		panel_ref = {close: jasmine.createSpy('close'), setResult: jasmine.createSpy('setResult')};

		await TestBed.configureTestingModule({
			imports: [OrcArkSubsectionDashboardModule],
			providers: [
				{provide: FORM_PANEL_DATA, useValue: {action, info: null, balance}},
				{provide: FormPanelRef, useValue: panel_ref},
				{provide: ArkService, useValue: ark_service},
				{provide: EventService, useValue: event_service},
			],
		}).compileComponents();

		fixture = TestBed.createComponent(ArkSubsectionDashboardActionComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	};

	describe('receive', () => {
		beforeEach(() => configure('receive'));

		it('should create', () => {
			expect(component).toBeTruthy();
			expect(component.title).toBe('Receive over Lightning');
		});

		it('needs an amount', () => {
			expect(component.can_submit()).toBeFalse();
			component.form.controls.amount.setValue(1000);
			expect(component.can_submit()).toBeTrue();
		});

		it('shows the invoice it created with a QR code and stays open', () => {
			component.form.controls.amount.setValue(1000);
			component.form.controls.description.setValue(' Mint top-up ');
			component.onSubmit();
			fixture.detectChanges();
			expect(ark_service['createLightningInvoice']).toHaveBeenCalledWith(1000, 'Mint top-up');
			expect(component.invoice()).toBe('lntbs1invoice');
			expect(fixture.nativeElement.querySelector('orc-graphic-qr')).not.toBeNull();
			expect(fixture.nativeElement.textContent).toContain('Copy invoice');
			expect(panel_ref.close).not.toHaveBeenCalled();
		});
	});

	describe('pay', () => {
		beforeEach(() => configure('pay'));

		it('pays a destination without an amount when none is given', () => {
			component.form.controls.destination.setValue(' lntbs1xyz ');
			component.onSubmit();
			expect(ark_service['payLightning']).toHaveBeenCalledWith('lntbs1xyz', null);
			expect(panel_ref.setResult).toHaveBeenCalledWith({action: 'pay', value: 'paid'});
			expect(panel_ref.close).toHaveBeenCalled();
		});

		it("stays open and toasts barkd's error when the payment fails", () => {
			const errors = new OrchardErrors([{message: 'ArkRpcActionError', extensions: {code: 130002, details: 'no route found'}}]);
			ark_service['payLightning'].and.returnValue(throwError(() => errors));
			component.form.controls.destination.setValue('lntbs1xyz');
			component.onSubmit();
			expect(panel_ref.close).not.toHaveBeenCalled();
			expect(component.submitting()).toBeFalse();
			expect(component.form.enabled).toBeTrue();
			const last = event_service.registerEvent.calls.mostRecent().args[0] as EventData;
			expect(last.type).toBe('ERROR');
			expect(last.message).toContain('no route found');
		});
	});

	describe('board', () => {
		beforeEach(() => configure('board'));

		it('shows an on-chain address to fund the board', () => {
			expect(ark_service['createOnchainAddress']).toHaveBeenCalled();
			expect(component.address()).toBe('tb1qboardaddress');
		});

		it('boards everything when no amount is given', () => {
			expect(component.submit_label()).toBe('Board all on-chain funds');
			component.onSubmit();
			expect(ark_service['board']).toHaveBeenCalledWith(null);
			expect(panel_ref.close).toHaveBeenCalled();
		});
	});

	describe('board without confirmed on-chain funds', () => {
		beforeEach(() =>
			configure(
				'board',
				new ArkBalance({
					spendable_sat: 0,
					pending_lightning_send_sat: 0,
					claimable_lightning_receive_sat: 0,
					pending_in_round_sat: 0,
					pending_board_sat: 0,
					pending_exit_sat: 0,
					onchain_total_sat: 5000,
					onchain_confirmed_sat: 0,
				}),
			),
		);

		it('holds the board back but still shows the address to fund', () => {
			expect(component.can_submit()).toBeFalse();
			expect(component.address()).toBe('tb1qboardaddress');
			expect(fixture.nativeElement.textContent).toContain('No confirmed on-chain funds');
		});
	});

	describe('send', () => {
		beforeEach(() => configure('send'));

		it('needs an address and an amount', () => {
			component.form.controls.destination.setValue('tb1qdest');
			expect(component.can_submit()).toBeFalse();
			component.form.controls.amount.setValue(1.5);
			expect(component.can_submit()).toBeFalse();
			component.form.controls.amount.setValue(1500);
			component.onSubmit();
			expect(ark_service['sendOnchain']).toHaveBeenCalledWith('tb1qdest', 1500);
		});
	});

	describe('offboard', () => {
		beforeEach(() => configure('offboard'));

		it('asks for a confirmation before offboarding', () => {
			component.onSubmit();
			expect(component.confirming()).toBeTrue();
			expect(ark_service['offboardAll']).not.toHaveBeenCalled();
			expect(component.submit_label()).toBe('Confirm offboard');
			component.onSubmit();
			expect(ark_service['offboardAll']).toHaveBeenCalledWith(null);
			expect(panel_ref.close).toHaveBeenCalled();
		});

		it('steps back from the confirmation', () => {
			component.onSubmit();
			component.onCancelConfirm();
			expect(component.confirming()).toBeFalse();
		});
	});
});
