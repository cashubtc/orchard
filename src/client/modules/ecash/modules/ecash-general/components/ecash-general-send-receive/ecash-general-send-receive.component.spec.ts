/* Core Dependencies */
import {signal} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Application Dependencies */
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';
import {FORM_PANEL_DATA} from '@client/modules/form/services/form-panel/form-panel.types';
/* Native Dependencies */
import {OrcEcashGeneralModule} from '@client/modules/ecash/modules/ecash-general/ecash-general.module';
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashSendReceivePanelData} from '@client/modules/ecash/modules/ecash-general/types/ecash-general.types';
/* Local Dependencies */
import {EcashGeneralSendReceiveComponent} from './ecash-general-send-receive.component';

describe('EcashGeneralSendReceiveComponent', () => {
	let component: EcashGeneralSendReceiveComponent;
	let fixture: ComponentFixture<EcashGeneralSendReceiveComponent>;

	const options = (): HTMLButtonElement[] => Array.from(fixture.nativeElement.querySelectorAll('[role="option"]'));

	beforeEach(async () => {
		const data: EcashSendReceivePanelData = {direction: 'receive', mints: signal([]), balances: signal([]), changed: () => {}};
		await TestBed.configureTestingModule({
			imports: [OrcEcashGeneralModule],
			providers: [
				{provide: FORM_PANEL_DATA, useValue: data},
				{provide: FormPanelRef, useValue: {close: jasmine.createSpy('close')}},
				{provide: EcashService, useValue: {}},
			],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashGeneralSendReceiveComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('opens on receiving a token, listing what receiving offers', () => {
		expect(component.method()).toBe('ecash');
		expect(component.methods_title).toBe('Receive with');
		expect(component.options.map((option) => option.description)).toEqual(['Paste or scan a token']);
	});

	it('picks a method from the list and returns to its screens', () => {
		component.picking.set(true);
		fixture.detectChanges();
		expect(options()[0].getAttribute('aria-selected')).toBe('true');

		options()[0].click();
		fixture.detectChanges();
		expect(component.picking()).toBeFalse();
		expect(options().length).toBe(0);
	});
});
