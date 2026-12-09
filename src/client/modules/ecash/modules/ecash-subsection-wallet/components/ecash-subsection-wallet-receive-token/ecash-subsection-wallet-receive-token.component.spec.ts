/* Core Dependencies */
import {ComponentFixture, TestBed, fakeAsync, tick} from '@angular/core/testing';
import {HttpErrorResponse} from '@angular/common/http';
/* Vendor Dependencies */
import {of, throwError} from 'rxjs';
/* Application Dependencies */
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
import {ScanService} from '@client/modules/scan/services/scan/scan.service';
/* Native Dependencies */
import {OrcEcashSubsectionWalletModule} from '@client/modules/ecash/modules/ecash-subsection-wallet/ecash-subsection-wallet.module';
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
import {EcashReceiveTokenPreview} from '@client/modules/ecash/classes/ecash-receive-token-preview.class';
/* Shared Dependencies */
import {
	OrchardEcashMintLookup,
	OrchardEcashReceiveTokenPreview,
	WalletMintMatch,
	WalletOperationState,
	WalletOperationType,
} from '@shared/generated.types';
/* Local Dependencies */
import {EcashSubsectionWalletReceiveTokenComponent} from './ecash-subsection-wallet-receive-token.component';

describe('EcashSubsectionWalletReceiveTokenComponent', () => {
	let component: EcashSubsectionWalletReceiveTokenComponent;
	let fixture: ComponentFixture<EcashSubsectionWalletReceiveTokenComponent>;
	let ecash_service: {previewReceiveToken: jasmine.Spy; receiveToken: jasmine.Spy; settle: jasmine.Spy};
	let panel_ref: {close: jasmine.Spy; setResult: jasmine.Spy};
	let motion: {go: jasmine.Spy};

	const TOKEN = 'cashuBo2F0gqJhaUgA_9SLj17PgGFwgaNhYQFhc3hAYWNjMTI0MzVlN2I4NDg0YzNjZjE4NTAxNDkyMThhZjkwZjcxNmE1MmJmNGE1ZWQzNDdl';
	const NUTS = {nut4: {disabled: false, methods: []}, nut5: {disabled: false, methods: []}};
	const kelp = new EcashMint({
		id: 'mint-1',
		urls: ['https://mint.kelp.example'],
		is_orchard: false,
		created_at: 0,
		info: {name: 'Kelp Mint', nuts: NUTS},
	});

	/** A preview of a 5,000 sat token from a mint the wallet has, unless told otherwise */
	function previewOf(
		mint: Partial<OrchardEcashMintLookup> = {match: WalletMintMatch.Url, mint_id: 'mint-1'},
		token: Partial<OrchardEcashReceiveTokenPreview> = {},
	): EcashReceiveTokenPreview {
		return new EcashReceiveTokenPreview({
			amount: 5000,
			fee: 0,
			unit: 'sat',
			claimed: false,
			mint: {url: 'https://mint.kelp.example', ...mint},
			...token,
		});
	}

	/** The receive operation, in a state */
	function operationIn(state: WalletOperationState): EcashOperation {
		return new EcashOperation({
			id: 'op-1',
			mint_id: 'mint-1',
			type: WalletOperationType.Receive,
			state,
			unit: 'sat',
			amount: 5000,
			created_at: 0,
			updated_at: 0,
		});
	}

	beforeEach(async () => {
		ecash_service = {
			previewReceiveToken: jasmine.createSpy('previewReceiveToken').and.returnValue(of(previewOf())),
			receiveToken: jasmine.createSpy('receiveToken').and.returnValue(of(operationIn(WalletOperationState.Finalized))),
			settle: jasmine.createSpy('settle').and.callFake((operation: EcashOperation) => of(operation)),
		};
		panel_ref = {close: jasmine.createSpy('close'), setResult: jasmine.createSpy('setResult')};
		motion = {go: jasmine.createSpy('go').and.callFake((_nav: string, change: () => void) => change())};

		await TestBed.configureTestingModule({
			imports: [OrcEcashSubsectionWalletModule],
			providers: [
				{provide: EcashService, useValue: ecash_service},
				{provide: FormPanelRef, useValue: panel_ref},
				{provide: FormPanelMotionService, useValue: motion},
				{provide: ScanService, useValue: {available: () => Promise.resolve(false), open: () => new Promise(() => undefined)}},
			],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashSubsectionWalletReceiveTokenComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('mints', [kelp]);
		fixture.componentRef.setInput('balances', [new EcashBalance({mint_id: 'mint-1', unit: 'sat', balance: 17400})]);
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('marks the token field for the panel to focus once open, and focuses it on coming back from the review', fakeAsync(() => {
		const field = (): HTMLTextAreaElement => fixture.nativeElement.querySelector('textarea');
		expect(field().hasAttribute('cdkFocusInitial')).toBeTrue();

		component.form.controls.token.setValue(TOKEN);
		tick(300);
		fixture.detectChanges();
		expect(component.step()).toBe('review');
		expect(motion.go).toHaveBeenCalledWith('forward', jasmine.any(Function));

		component.onBack();
		fixture.detectChanges();
		expect(component.step()).toBe('paste');
		expect(motion.go).toHaveBeenCalledWith('back', jasmine.any(Function));
		expect(document.activeElement).toBe(field());
		expect(fixture.nativeElement.textContent).toContain('from Kelp Mint');
	}));

	it('opens on a token handed over from Pay to, checking it as if pasted', fakeAsync(() => {
		const handed = TestBed.createComponent(EcashSubsectionWalletReceiveTokenComponent);
		handed.componentRef.setInput('mints', [kelp]);
		handed.componentRef.setInput('balances', []);
		handed.componentRef.setInput('token', TOKEN);
		handed.detectChanges();
		expect(handed.componentInstance.form.controls.token.value).toBe(TOKEN);

		tick(300);
		expect(ecash_service.previewReceiveToken).toHaveBeenCalledWith(TOKEN);
		expect(handed.componentInstance.step()).toBe('review');
	}));

	it('scans a token into the field one level deeper, checking it as if pasted', fakeAsync(() => {
		component.onScan();
		fixture.detectChanges();
		expect(motion.go).toHaveBeenCalledWith('forward', jasmine.any(Function));
		expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-scan')?.textContent).toContain(
			'Point the camera at a token’s QR code',
		);
		expect(fixture.nativeElement.querySelector('orc-form-panel-layout').inert).toBeTrue();

		component.onScanned(TOKEN);
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-scan')).toBeNull();
		tick(300);
		expect(ecash_service.previewReceiveToken).toHaveBeenCalledWith(TOKEN);
		expect(component.step()).toBe('review');
	}));

	it('checks a pasted token once typing settles, then reviews it', fakeAsync(() => {
		component.form.controls.token.setValue(` cashu:${TOKEN} `);
		tick(299);
		expect(ecash_service.previewReceiveToken).not.toHaveBeenCalled();
		tick(1);

		expect(ecash_service.previewReceiveToken).toHaveBeenCalledWith(TOKEN);
		expect(component.step()).toBe('review');
		expect(component.mint_name()).toBe('Kelp Mint');
		expect(component.caption()).toBeNull();
	}));

	it('says why text cannot be received: not a token, or a token already claimed', fakeAsync(() => {
		component.form.controls.token.setValue('hello');
		tick(300);
		expect(component.error()).toBe('That is not an ecash token.');
		expect(ecash_service.previewReceiveToken).not.toHaveBeenCalled();

		ecash_service.previewReceiveToken.and.returnValue(of(previewOf(undefined, {claimed: true})));
		component.form.controls.token.setValue(TOKEN);
		tick(300);
		expect(component.error()).toBe('This token was already claimed.');
		expect(component.step()).toBe('paste');
	}));

	it("says when Orchard's server can't be reached, and checks the next paste", fakeAsync(() => {
		ecash_service.previewReceiveToken.and.returnValue(throwError(() => new HttpErrorResponse({status: 0})));
		component.form.controls.token.setValue(TOKEN);
		tick(300);
		expect(component.error()).toContain("Orchard's server did not respond");

		ecash_service.previewReceiveToken.and.returnValue(of(previewOf()));
		component.form.controls.token.setValue(`${TOKEN} `);
		tick(300);
		expect(component.step()).toBe('review');
	}));

	it('receives a token from a new mint by adding it, then shows what landed and the balance there', fakeAsync(() => {
		ecash_service.previewReceiveToken.and.returnValue(of(previewOf({match: null, info: {name: 'Spruce Mint', nuts: NUTS}})));
		const received = jasmine.createSpy('received');
		component.received.subscribe(received);
		component.form.controls.token.setValue(TOKEN);
		tick(300);
		expect(component.new_mint()).toBeTrue();
		expect(component.caption()).toBe('Spruce Mint is added to your wallet and holds this ecash.');

		component.onReceive();
		expect(ecash_service.receiveToken).toHaveBeenCalledWith({token: TOKEN, add_mint: true});
		expect(component.step()).toBe('done');
		expect(received).toHaveBeenCalledWith(operationIn(WalletOperationState.Finalized));
		expect(component.received_balance()).toBe(17400);
	}));

	it('adds a known mint’s new URL, and receives from a mint the wallet has without adding anything', fakeAsync(() => {
		ecash_service.previewReceiveToken.and.returnValue(of(previewOf({match: WalletMintMatch.Pubkey, mint_id: 'mint-1'})));
		component.form.controls.token.setValue(TOKEN);
		tick(300);
		expect(component.caption()).toBe('Same mint as Kelp Mint, matched by its key. This URL is added to it.');
		component.onReceive();
		expect(ecash_service.receiveToken).toHaveBeenCalledWith({token: TOKEN, add_mint: true});

		ecash_service.previewReceiveToken.and.returnValue(of(previewOf()));
		component.form.controls.token.setValue(`${TOKEN} `);
		tick(300);
		component.onReceive();
		expect(ecash_service.receiveToken).toHaveBeenCalledWith({token: TOKEN, add_mint: false});
	}));

	it('waits for a receive still running to settle, telling the page while it runs', fakeAsync(() => {
		ecash_service.receiveToken.and.returnValue(of(operationIn(WalletOperationState.Executing)));
		ecash_service.settle.and.returnValue(of(operationIn(WalletOperationState.Finalized)));
		component.form.controls.token.setValue(TOKEN);
		tick(300);
		component.onReceive();

		expect(ecash_service.settle).toHaveBeenCalledWith(operationIn(WalletOperationState.Executing));
		expect(component.step()).toBe('done');
		expect(panel_ref.setResult.calls.allArgs()).toEqual([[true], [false]]);
	}));

	it('says a receive finishes on its own when its watch drops, holding Receive until another paste', fakeAsync(() => {
		ecash_service.receiveToken.and.returnValue(of(operationIn(WalletOperationState.Executing)));
		ecash_service.settle.and.returnValue(throwError(() => new Error('socket closed')));
		component.form.controls.token.setValue(TOKEN);
		tick(300);
		component.onReceive();
		fixture.detectChanges();

		expect(component.failure()).toBe('Lost the connection; the receive finishes on its own');
		expect(panel_ref.setResult.calls.allArgs()).toEqual([[true]]);
		expect(fixture.nativeElement.querySelector('.ecash-receive-token-submit').disabled).toBeTrue();
		component.onReceive();
		expect(ecash_service.receiveToken).toHaveBeenCalledTimes(1);

		component.form.controls.token.setValue(`${TOKEN} `);
		expect(component.lost()).toBeFalse();
		tick(300);
	}));

	it('shows the fee on the review, and what lands net of it', fakeAsync(() => {
		ecash_service.previewReceiveToken.and.returnValue(of(previewOf({match: null}, {fee: 1})));
		component.form.controls.token.setValue(TOKEN);
		tick(300);
		fixture.detectChanges();

		expect(component.landing()).toBe(4999);
		expect(fixture.nativeElement.textContent).toContain('Fee');
	}));

	it("shows the server's refusal in the panel and lets the receive be tried again", fakeAsync(() => {
		const errors = new OrchardErrors([{message: 'EcashWalletError', extensions: {code: 70001, details: 'Token already claimed'}}]);
		ecash_service.receiveToken.and.returnValue(throwError(() => errors));
		component.form.controls.token.setValue(TOKEN);
		tick(300);
		component.onReceive();
		fixture.detectChanges();

		expect(component.failure()).toBe('Token already claimed');
		expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Token already claimed');
		expect(panel_ref.setResult).toHaveBeenCalledWith(false);
		expect(component.receiving()).toBeFalse();
		expect(component.step()).toBe('review');

		ecash_service.receiveToken.and.returnValue(of(operationIn(WalletOperationState.Finalized)));
		component.onReceive();
		expect(component.failure()).toBeNull();
	}));

	describe("the user's own unclaimed token", () => {
		/** Their send, as receiving its token left it */
		function sendIn(state: WalletOperationState): EcashOperation {
			return new EcashOperation({...operationIn(state), id: 'op-9', type: WalletOperationType.Send, reclaimed: 5000, claimed: 0});
		}

		beforeEach(fakeAsync(() => {
			ecash_service.previewReceiveToken.and.returnValue(of(previewOf(undefined, {send_id: 'op-9'})));
			component.form.controls.token.setValue(TOKEN);
			tick(300);
			fixture.detectChanges();
		}));

		it('says receiving takes it back, then ends on what came back and tells the page', () => {
			const received = jasmine.createSpy('received');
			component.received.subscribe(received);
			const text = (): string => fixture.nativeElement.textContent.replace(/\s+/g, ' ');
			expect(text()).toContain('Your unclaimed token. Receiving it takes it back.');
			expect(fixture.nativeElement.querySelector('.ecash-receive-token-submit').textContent).toContain('Reclaim');

			ecash_service.receiveToken.and.returnValue(of(sendIn(WalletOperationState.Reclaimed)));
			component.onReceive();
			fixture.detectChanges();
			expect(component.step()).toBe('done');
			expect(text()).toContain('Reclaimed');
			expect(received).toHaveBeenCalledOnceWith(sendIn(WalletOperationState.Reclaimed));
		});

		it('says it was already claimed when someone took all of it first', () => {
			ecash_service.receiveToken.and.returnValue(of(sendIn(WalletOperationState.Finalized)));
			component.onReceive();
			fixture.detectChanges();
			expect(component.step()).toBe('review');
			expect(component.failure()).toBe('This token was already claimed.');
		});
	});
});
