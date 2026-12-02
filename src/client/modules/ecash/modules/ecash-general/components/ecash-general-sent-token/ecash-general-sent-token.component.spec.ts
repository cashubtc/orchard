/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {Clipboard} from '@angular/cdk/clipboard';
/* Vendor Dependencies */
import {DateTime} from 'luxon';
import {NEVER, Subject, of, throwError} from 'rxjs';
/* Application Dependencies */
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';
/* Native Dependencies */
import {OrcEcashGeneralModule} from '@client/modules/ecash/modules/ecash-general/ecash-general.module';
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
/* Shared Dependencies */
import {WalletOperationState, WalletOperationType} from '@shared/generated.types';
/* Local Dependencies */
import {EcashGeneralSentTokenComponent} from './ecash-general-sent-token.component';

describe('EcashGeneralSentTokenComponent', () => {
	let component: EcashGeneralSentTokenComponent;
	let fixture: ComponentFixture<EcashGeneralSentTokenComponent>;
	let ecash_service: {loadOperationToken: jasmine.Spy; watchOperation: jasmine.Spy; checkSend: jasmine.Spy};
	let clipboard: {copy: jasmine.Spy};
	let panel_ref: {close: jasmine.Spy};
	let watched: Subject<EcashOperation>;

	const TOKEN = 'cashuBo2F0gqJhaUgA_9SLj17PgGFwgaNhYQFhc3hAYWNjMTI0MzVlN2I4NDg0YzNjZjE4NTAxNDkyMThhZjkwZjcxNmE1MmJmNGE1ZWQzNDdl';
	const kelp = new EcashMint({
		id: 'kelp',
		urls: ['https://mint.kelp.example'],
		is_orchard: false,
		created_at: 0,
		info: {name: 'Kelp Mint', nuts: {nut4: {disabled: false, methods: []}, nut5: {disabled: false, methods: []}}},
	});
	const sendIn = (state: WalletOperationState): EcashOperation =>
		new EcashOperation({
			id: 'op-1',
			mint_id: 'kelp',
			type: WalletOperationType.Send,
			state,
			unit: 'sat',
			amount: 2100,
			memo: 'Coffee',
			created_at: 0,
			updated_at: 0,
		});
	const text = (): string => fixture.nativeElement.textContent.replace(/\s+/g, ' ');

	beforeEach(async () => {
		watched = new Subject<EcashOperation>();
		ecash_service = {
			loadOperationToken: jasmine.createSpy('loadOperationToken').and.returnValue(of(TOKEN)),
			watchOperation: jasmine.createSpy('watchOperation').and.returnValue(watched),
			checkSend: jasmine.createSpy('checkSend').and.returnValue(of(sendIn(WalletOperationState.Pending))),
		};
		clipboard = {copy: jasmine.createSpy('copy').and.returnValue(true)};
		panel_ref = {close: jasmine.createSpy('close')};
		await TestBed.configureTestingModule({
			imports: [OrcEcashGeneralModule],
			providers: [
				{provide: EcashService, useValue: ecash_service},
				{provide: Clipboard, useValue: clipboard},
				{provide: FormPanelRef, useValue: panel_ref},
				{provide: FormPanelMotionService, useValue: {go: (_nav: string, change: () => void) => change()}},
			],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashGeneralSentTokenComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('operation', sendIn(WalletOperationState.Pending));
		fixture.componentRef.setInput('mints', [kelp]);
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('keeps saying why the token could not be loaded after a check, rather than loading forever, and loads it again on request', () => {
		ecash_service.loadOperationToken.and.returnValue(throwError(() => new Error('offline')));
		fixture.componentRef.setInput('operation', new EcashOperation({...sendIn(WalletOperationState.Pending), id: 'op-2'}));
		component.token.set(null);
		fixture.detectChanges();
		component.onCheck();
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('mat-spinner')).toBeNull();
		expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();

		ecash_service.loadOperationToken.and.returnValue(of(TOKEN));
		const retry: HTMLButtonElement = fixture.nativeElement.querySelector('.ecash-sent-token-qr button');
		expect(retry.textContent).toContain('Try again');
		retry.click();
		fixture.detectChanges();
		expect(ecash_service.loadOperationToken).toHaveBeenCalledWith('op-2');
		expect(component.token_failure()).toBeNull();
		expect(fixture.nativeElement.querySelector('orc-graphic-qr')).not.toBeNull();
	});

	it('shows the token as a QR with what it holds, still unclaimed, and copies it', () => {
		expect(ecash_service.loadOperationToken).toHaveBeenCalledWith('op-1');
		expect(fixture.nativeElement.querySelector('orc-graphic-qr')).not.toBeNull();
		expect(text()).toContain('Not claimed yet');
		expect(text()).toContain('Kelp Mint');
		expect(text()).toContain('Coffee');

		fixture.nativeElement.querySelector('.ecash-sent-token-submit').click();
		fixture.detectChanges();
		expect(clipboard.copy).toHaveBeenCalledWith(TOKEN);
		expect(text()).toContain('Copied');
	});

	it('says a token made within the minute was created just now', () => {
		const created_at = DateTime.now().toUnixInteger();
		fixture.componentRef.setInput('operation', new EcashOperation({...sendIn(WalletOperationState.Pending), created_at}));
		fixture.detectChanges();
		expect(text()).toContain('Just now');
	});

	it('plays a token too long for one QR as an animated QR', () => {
		ecash_service.loadOperationToken.and.returnValue(of(TOKEN.padEnd(700, 'x')));
		fixture.componentRef.setInput('operation', sendIn(WalletOperationState.Pending));
		component.token.set(TOKEN.padEnd(700, 'x'));
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('orc-graphic-qr-animated')).not.toBeNull();
	});

	it('offers a long token as one dense code too, unless it is too long for one', () => {
		const modes = (): HTMLButtonElement[] => Array.from(fixture.nativeElement.querySelectorAll('[role="radio"]'));
		expect(modes().length).toBe(0);

		component.token.set(TOKEN.padEnd(700, 'x'));
		fixture.detectChanges();
		expect(modes().map((mode) => mode.getAttribute('aria-checked'))).toEqual(['true', 'false']);

		modes()[1].click();
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('orc-graphic-qr-animated')).toBeNull();
		expect(fixture.nativeElement.querySelector('orc-graphic-qr')).not.toBeNull();
		expect(text()).toContain('Hold the camera close and steady.');

		component.token.set(TOKEN.padEnd(3000, 'x'));
		fixture.detectChanges();
		expect(modes()[1].disabled).toBeTrue();
		expect(fixture.nativeElement.querySelector('orc-graphic-qr-animated')).not.toBeNull();
	});

	it('turns to claimed once the watch sees it redeemed, telling the page once', () => {
		const changed = jasmine.createSpy('changed');
		component.changed.subscribe(changed);
		watched.next(sendIn(WalletOperationState.Pending));
		watched.next(sendIn(WalletOperationState.Finalized));
		fixture.detectChanges();
		expect(text()).toContain('Claimed');
		expect(changed).toHaveBeenCalledOnceWith(sendIn(WalletOperationState.Finalized));

		fixture.nativeElement.querySelector('.ecash-sent-token-submit').click();
		expect(panel_ref.close).toHaveBeenCalled();
	});

	it('checks with the mint on request, staying unclaimed when it is', () => {
		ecash_service.watchOperation.and.returnValue(NEVER);
		component.onCheck();
		expect(ecash_service.checkSend).toHaveBeenCalledWith('op-1');
		expect(component.settled()).toBeFalse();

		ecash_service.checkSend.and.returnValue(of(sendIn(WalletOperationState.Finalized)));
		component.onCheck();
		expect(component.settled()).toBeTrue();
	});
});
