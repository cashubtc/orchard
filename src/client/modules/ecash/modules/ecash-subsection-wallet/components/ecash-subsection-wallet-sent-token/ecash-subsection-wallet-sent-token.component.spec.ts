/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {Clipboard} from '@angular/cdk/clipboard';
/* Vendor Dependencies */
import {DateTime} from 'luxon';
import {Subject, of, throwError} from 'rxjs';
/* Application Dependencies */
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
/* Native Dependencies */
import {OrcEcashSubsectionWalletModule} from '@client/modules/ecash/modules/ecash-subsection-wallet/ecash-subsection-wallet.module';
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
/* Shared Dependencies */
import {WalletOperationState, WalletOperationType} from '@shared/generated.types';
/* Local Dependencies */
import {EcashSubsectionWalletSentTokenComponent} from './ecash-subsection-wallet-sent-token.component';

describe('EcashSubsectionWalletSentTokenComponent', () => {
	let component: EcashSubsectionWalletSentTokenComponent;
	let fixture: ComponentFixture<EcashSubsectionWalletSentTokenComponent>;
	let ecash_service: {
		loadOperationToken: jasmine.Spy;
		watchOperation: jasmine.Spy;
		reclaimSend: jasmine.Spy;
		settle: jasmine.Spy;
	};
	let clipboard: {copy: jasmine.Spy};
	let panel_ref: {close: jasmine.Spy; setResult: jasmine.Spy};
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
	const reclaimedOf = (claimed: number): EcashOperation =>
		new EcashOperation({...sendIn(WalletOperationState.Reclaimed), reclaimed: 2100 - claimed, claimed});
	const text = (): string => fixture.nativeElement.textContent.replace(/\s+/g, ' ');
	const button = (selector: string): HTMLButtonElement => fixture.nativeElement.querySelector(selector);

	beforeEach(async () => {
		watched = new Subject<EcashOperation>();
		ecash_service = {
			loadOperationToken: jasmine.createSpy('loadOperationToken').and.returnValue(of(TOKEN)),
			watchOperation: jasmine.createSpy('watchOperation').and.returnValue(watched),
			reclaimSend: jasmine.createSpy('reclaimSend').and.returnValue(of(reclaimedOf(0))),
			settle: jasmine.createSpy('settle').and.callFake((operation: EcashOperation) => of(operation)),
		};
		clipboard = {copy: jasmine.createSpy('copy').and.returnValue(true)};
		panel_ref = {close: jasmine.createSpy('close'), setResult: jasmine.createSpy('setResult')};
		await TestBed.configureTestingModule({
			imports: [OrcEcashSubsectionWalletModule],
			providers: [
				{provide: EcashService, useValue: ecash_service},
				{provide: Clipboard, useValue: clipboard},
				{provide: FormPanelRef, useValue: panel_ref},
				{provide: FormPanelMotionService, useValue: {go: (_nav: string, change: () => void) => change()}},
			],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashSubsectionWalletSentTokenComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('operation', sendIn(WalletOperationState.Pending));
		fixture.componentRef.setInput('mints', [kelp]);
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('says why the token could not be loaded, rather than loading forever, and loads it again on request', () => {
		ecash_service.loadOperationToken.and.returnValue(throwError(() => new Error('offline')));
		fixture.componentRef.setInput('operation', new EcashOperation({...sendIn(WalletOperationState.Pending), id: 'op-2'}));
		component.token.set(null);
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
		expect(fixture.nativeElement.querySelector('.ecash-sent-token-status').textContent.trim()).toBe('');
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

	it('stays unclaimed while a reclaim runs, rather than reading it as claimed', () => {
		watched.next(sendIn(WalletOperationState.Executing));
		fixture.detectChanges();
		expect(component.settled()).toBeFalse();
		expect(text()).not.toContain('Claimed');
	});

	it('reclaims on a tap, then shows what came back and tells the page', () => {
		const changed = jasmine.createSpy('changed');
		component.changed.subscribe(changed);
		button('.ecash-sent-token-reclaim').click();
		fixture.detectChanges();
		expect(ecash_service.reclaimSend).toHaveBeenCalledOnceWith('op-1');
		expect(text()).toContain('Reclaimed');
		expect(changed).toHaveBeenCalledOnceWith(reclaimedOf(0));
		expect(panel_ref.setResult.calls.allArgs()).toEqual([[{operation_id: 'op-1'}], [false]]);
	});

	it('tells the page a reclaim may still run when its watch drops, and drops a refusal landing after someone claimed the token', () => {
		ecash_service.reclaimSend.and.returnValue(throwError(() => new Error('socket closed')));
		component.onReclaim();
		expect(panel_ref.setResult.calls.allArgs()).toEqual([[{operation_id: 'op-1'}]]);
		expect(component.failure()).not.toBeNull();

		const reclaim = new Subject<EcashOperation>();
		ecash_service.reclaimSend.and.returnValue(reclaim);
		component.onReclaim();
		watched.next(sendIn(WalletOperationState.Finalized));
		const details = 'Only an unclaimed token can be reclaimed';
		reclaim.error(new OrchardErrors([{message: 'EcashWalletError', extensions: {code: 70001, details}}]));
		fixture.detectChanges();
		expect(text()).toContain('Claimed');
		expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
	});

	it('shows a token claimed before the reclaim as claimed, and a reclaim put back to waiting with the reason', () => {
		ecash_service.reclaimSend.and.returnValue(of(new EcashOperation({...sendIn(WalletOperationState.Pending), error: 'Mint offline'})));
		component.onReclaim();
		fixture.detectChanges();
		expect(component.reclaiming()).toBeFalse();
		expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Mint offline');
		expect(component.settled()).toBeFalse();

		ecash_service.reclaimSend.and.returnValue(of(sendIn(WalletOperationState.Finalized)));
		component.onReclaim();
		fixture.detectChanges();
		expect(text()).toContain('Claimed');
		expect(component.reclaimed()).toBeFalse();
	});
});
