/* Core Dependencies */
import {ComponentFixture, TestBed, fakeAsync, tick} from '@angular/core/testing';
/* Vendor Dependencies */
import {MatBottomSheetRef} from '@angular/material/bottom-sheet';
import {NEVER, Subject, of, throwError} from 'rxjs';
/* Application Dependencies */
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
/* Native Dependencies */
import {OrcEcashSubsectionWalletModule} from '@client/modules/ecash/modules/ecash-subsection-wallet/ecash-subsection-wallet.module';
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
import {EcashSendTokenPreview} from '@client/modules/ecash/classes/ecash-send-token-preview.class';
/* Shared Dependencies */
import {WalletOperationState, WalletOperationType} from '@shared/generated.types';
/* Local Dependencies */
import {EcashSubsectionWalletSendTokenComponent} from './ecash-subsection-wallet-send-token.component';

describe('EcashSubsectionWalletSendTokenComponent', () => {
	let component: EcashSubsectionWalletSendTokenComponent;
	let fixture: ComponentFixture<EcashSubsectionWalletSendTokenComponent>;
	let ecash_service: {previewSendToken: jasmine.Spy; sendToken: jasmine.Spy; settle: jasmine.Spy};
	let panel_ref: {close: jasmine.Spy; setResult: jasmine.Spy};

	const NUTS = {nut4: {disabled: false, methods: []}, nut5: {disabled: false, methods: []}};
	const kelp = new EcashMint({
		id: 'kelp',
		urls: ['https://mint.kelp.example'],
		is_orchard: false,
		created_at: 0,
		info: {name: 'Kelp Mint', nuts: NUTS},
	});
	const cedar = new EcashMint({
		id: 'cedar',
		urls: ['https://mint.cedar.example'],
		is_orchard: false,
		created_at: 0,
		info: {name: 'Cedar Mint', nuts: NUTS},
	});

	const preview = (amount: number, fee = 0, sufficient = true): EcashSendTokenPreview =>
		new EcashSendTokenPreview({amount, fee, total: amount + fee, sufficient, balance: 3150});
	const sendIn = (state: WalletOperationState): EcashOperation =>
		new EcashOperation({
			id: 'op-1',
			mint_id: 'kelp',
			type: WalletOperationType.Send,
			state,
			unit: 'sat',
			amount: 2100,
			created_at: 0,
			updated_at: 0,
		});
	const note = (): string => fixture.nativeElement.querySelector('.ecash-amount-note').textContent.replace(/\s+/g, '');

	/** Types an amount as an edit, then lets its pricing land */
	const enter = (amount: number): void => {
		component.form.controls.amount.markAsDirty();
		component.form.controls.amount.setValue(amount);
		fixture.detectChanges();
		tick(300);
		fixture.detectChanges();
	};

	const configure = async (sheet: boolean) => {
		ecash_service = {
			previewSendToken: jasmine.createSpy('previewSendToken').and.returnValue(of(preview(2100, 2))),
			sendToken: jasmine.createSpy('sendToken').and.returnValue(of(sendIn(WalletOperationState.Pending))),
			settle: jasmine.createSpy('settle').and.callFake((operation: EcashOperation) => of(operation)),
		};
		panel_ref = {close: jasmine.createSpy('close'), setResult: jasmine.createSpy('setResult')};
		await TestBed.configureTestingModule({
			imports: [OrcEcashSubsectionWalletModule],
			providers: [
				{provide: EcashService, useValue: ecash_service},
				{provide: FormPanelRef, useValue: panel_ref},
				{provide: FormPanelMotionService, useValue: {go: (_nav: string, change: () => void) => change()}},
				...(sheet ? [{provide: MatBottomSheetRef, useValue: {}}] : []),
			],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashSubsectionWalletSendTokenComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('start', {mint: kelp, unit: 'sat'});
		fixture.componentRef.setInput('mints', [kelp, cedar]);
		fixture.componentRef.setInput('balances', [
			new EcashBalance({mint_id: 'kelp', unit: 'sat', balance: 3150}),
			new EcashBalance({mint_id: 'kelp', unit: 'usd', balance: 900}),
			new EcashBalance({mint_id: 'cedar', unit: 'sat', balance: 12400}),
		]);
		fixture.detectChanges();
	};

	let in_sheet = false;

	beforeEach(() => configure(in_sheet));

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('prices the amount once typing settles, noting the fee, then makes the token and hands it on', fakeAsync(() => {
		const sent = jasmine.createSpy('sent');
		component.sent.subscribe(sent);
		enter(2100);
		expect(ecash_service.previewSendToken).toHaveBeenCalledOnceWith({mint_id: 'kelp', unit: 'sat', amount: 2100});
		expect(note()).toBe('+₿2fee');
		expect(component.can_create()).toBeTrue();

		component.form.controls.memo.setValue(' Coffee ');
		component.onCreate();
		expect(ecash_service.sendToken).toHaveBeenCalledWith({mint_id: 'kelp', unit: 'sat', amount: 2100, memo: 'Coffee'});
		expect(sent).toHaveBeenCalledWith(sendIn(WalletOperationState.Pending));
		expect(panel_ref.setResult.calls.allArgs()).toEqual([[true], [false]]);
	}));

	it("says when the mint holds too little, or the server's reason it can't price the send", fakeAsync(() => {
		ecash_service.previewSendToken.and.returnValue(of(preview(5000, 0, false)));
		enter(5000);
		expect(note()).toBe('Notenoughatthismint');
		expect(component.can_create()).toBeFalse();

		const errors = new OrchardErrors([{message: 'EcashWalletError', extensions: {code: 70001, details: 'No ecash at this mint'}}]);
		ecash_service.previewSendToken.and.returnValue(throwError(() => errors));
		enter(4000);
		expect(note()).toBe('Noecashatthismint');
	}));

	it('drops a Max answer that lands after the send moved to another mint or unit', () => {
		const answer = new Subject<EcashSendTokenPreview>();
		ecash_service.previewSendToken.and.returnValue(answer);
		component.onMax();
		component.onUnit('usd');
		answer.next(preview(3140));
		expect(component.form.controls.amount.value).toBeNull();
		expect(component.maxing()).toBeFalse();
	});

	it('keeps the mint and method while a token is being made', () => {
		const methods = jasmine.createSpy('methods');
		component.methods.subscribe(methods);
		component.creating.set(true);
		component.onOpenMints();
		component.onMethods();
		expect(component.picking()).toBeFalse();
		expect(methods).not.toHaveBeenCalled();
	});

	it('fills in the most the mint can send, then prices it', fakeAsync(() => {
		ecash_service.previewSendToken.and.returnValue(of(preview(3140, 10)));
		component.onMax();
		expect(ecash_service.previewSendToken).toHaveBeenCalledWith({mint_id: 'kelp', unit: 'sat', max: true});
		expect(component.form.controls.amount.value).toBe(3140);
		TestBed.tick();
		tick(300);
		expect(ecash_service.previewSendToken).toHaveBeenCalledWith({mint_id: 'kelp', unit: 'sat', amount: 3140});
	}));

	it('sends from another mint in the same unit, clearing the amount', () => {
		component.form.controls.amount.setValue(21);
		component.onPickMint(cedar);
		expect(component.mint()).toBe(cedar);
		expect(component.unit()).toBe('sat');
		expect(component.form.controls.amount.value).toBeNull();
	});

	it('waits for a send still running until the token exists, and shows a refusal in the panel', () => {
		const sent = jasmine.createSpy('sent');
		component.sent.subscribe(sent);
		component.check.set({preview: preview(2100), error: null});
		component.form.controls.amount.setValue(2100);
		ecash_service.sendToken.and.returnValue(of(sendIn(WalletOperationState.Executing)));
		ecash_service.settle.and.returnValue(of(sendIn(WalletOperationState.Pending)));
		component.onCreate();
		expect(ecash_service.settle).toHaveBeenCalledWith(sendIn(WalletOperationState.Executing));
		expect(sent).toHaveBeenCalled();

		const errors = new OrchardErrors([{message: 'EcashWalletError', extensions: {code: 70001, details: 'Mint offline'}}]);
		ecash_service.sendToken.and.returnValue(throwError(() => errors));
		component.creating.set(false);
		component.onCreate();
		fixture.detectChanges();
		expect(component.failure()).toBe('Mint offline');
		expect(component.creating()).toBeFalse();
		expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Mint offline');
	});

	it('says a send finishes on its own when its watch drops, holding Create until the amount changes', () => {
		component.check.set({preview: preview(2100), error: null});
		component.form.controls.amount.setValue(2100);
		ecash_service.sendToken.and.returnValue(of(sendIn(WalletOperationState.Executing)));
		ecash_service.settle.and.returnValue(throwError(() => new Error('socket closed')));
		component.onCreate();
		expect(component.failure()).toBe('Lost the connection; the send finishes on its own');
		expect(panel_ref.setResult.calls.allArgs()).toEqual([[true]]);
		expect(component.can_create()).toBeFalse();

		component.form.controls.amount.setValue(2000);
		expect(component.lost()).toBeFalse();
		expect(component.failure()).toBeNull();
	});

	it('tells the page a send failed, prices again once it finds less at the mint, and clears the refusal on an edit', fakeAsync(() => {
		const failed = jasmine.createSpy('failed');
		component.failed.subscribe(failed);
		enter(2100);
		const errors = new OrchardErrors([{message: 'EcashWalletError', extensions: {code: 70001, details: 'Not enough funds'}}]);
		ecash_service.sendToken.and.returnValue(throwError(() => errors));
		component.onCreate();
		expect(failed).toHaveBeenCalled();

		ecash_service.previewSendToken.calls.reset();
		ecash_service.previewSendToken.and.returnValue(of(preview(2100, 2, false)));
		fixture.componentRef.setInput('balances', [new EcashBalance({mint_id: 'kelp', unit: 'sat', balance: 1000})]);
		fixture.detectChanges();
		tick(300);
		fixture.detectChanges();
		expect(ecash_service.previewSendToken).toHaveBeenCalledOnceWith({mint_id: 'kelp', unit: 'sat', amount: 2100});
		expect(note()).toBe('Notenoughatthismint');
		expect(component.can_create()).toBeFalse();
		expect(component.failure()).toBe('Not enough funds');

		enter(1000);
		expect(component.failure()).toBeNull();
	}));

	it('holds the amount still on desktop while Max finds the most, so what was typed isn’t overwritten', () => {
		const amount = component.form.controls.amount.value;
		ecash_service.previewSendToken.and.returnValue(NEVER);
		component.onMax();
		fixture.detectChanges();
		const input: HTMLInputElement = fixture.nativeElement.querySelector('input[aria-label="Amount"]');
		input.dispatchEvent(new InputEvent('beforeinput', {inputType: 'insertText', data: '5', cancelable: true}));
		expect(component.form.controls.amount.value).toBe(amount);
	});

	it('puts Max in the mint chip on desktop, and opens the mint list from the chip', () => {
		expect(fixture.nativeElement.querySelector('.ecash-mint-chip [aria-label="Use the full balance"]')).not.toBeNull();
		fixture.nativeElement.querySelector('button[aria-label="Mint: Kelp Mint"]').click();
		fixture.detectChanges();
		expect(component.picking()).toBeTrue();
		expect(fixture.nativeElement.querySelector('orc-form-panel-layout').inert).toBeTrue();
		expect(fixture.nativeElement.textContent).toContain('Send from');
		expect(fixture.nativeElement.textContent).not.toContain('Balances in');
		expect(fixture.nativeElement.querySelectorAll('[role="radio"]').length).toBe(2);
	});

	describe('in a bottom sheet', () => {
		beforeAll(() => (in_sheet = true));
		afterAll(() => (in_sheet = false));

		it('puts the unit and Max under the amount, which the keypad enters', () => {
			expect(fixture.nativeElement.querySelector('.ecash-mint-chip [aria-label="Use the full balance"]')).toBeNull();
			expect(fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-unit-picker')).not.toBeNull();
			expect(fixture.nativeElement.querySelector('[aria-label="Use the full balance"]')).not.toBeNull();
			const keys: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('.form-keypad-key'));
			for (const digit of ['2', '1']) keys.find((key) => key.textContent?.trim() === digit)?.click();
			expect(component.amount()).toBe(21);
		});

		it('holds the keypad still while Max finds the most, so a tap isn’t overwritten', () => {
			ecash_service.previewSendToken.and.returnValue(NEVER);
			component.onMax();
			fixture.detectChanges();
			const keys: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('.form-keypad-key'));
			expect(keys.every((key) => key.disabled)).toBeTrue();
		});

		it('folds the memo behind its toggle, which swaps it in for the keypad', () => {
			expect(fixture.nativeElement.querySelector('textarea')).toBeNull();
			expect(fixture.nativeElement.querySelector('orc-form-keypad')).not.toBeNull();

			fixture.nativeElement.querySelector('orc-ecash-subsection-wallet-memo-toggle button').click();
			fixture.detectChanges();
			expect(component.memo_open()).toBeTrue();
			expect(fixture.nativeElement.querySelector('textarea')).not.toBeNull();
			expect(fixture.nativeElement.querySelector('orc-form-keypad')).toBeNull();
		});
	});
});
