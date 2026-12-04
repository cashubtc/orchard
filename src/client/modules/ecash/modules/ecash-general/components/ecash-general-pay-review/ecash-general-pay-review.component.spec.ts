/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Vendor Dependencies */
import {Subject, of, throwError} from 'rxjs';
/* Application Dependencies */
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
import type {PaymentBolt11} from '@client/modules/payment/types/payment.types';
/* Native Dependencies */
import {OrcEcashGeneralModule} from '@client/modules/ecash/modules/ecash-general/ecash-general.module';
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashMeltQuote} from '@client/modules/ecash/classes/ecash-melt-quote.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
/* Shared Dependencies */
import {OrchardEcashMeltQuoteFee, WalletOperationState, WalletOperationType} from '@shared/generated.types';
/* Local Dependencies */
import {EcashGeneralPayReviewComponent} from './ecash-general-pay-review.component';

describe('EcashGeneralPayReviewComponent', () => {
	let component: EcashGeneralPayReviewComponent;
	let fixture: ComponentFixture<EcashGeneralPayReviewComponent>;
	let ecash_service: {payMeltQuote: jasmine.Spy; finish: jasmine.Spy; newMeltQuote: jasmine.Spy};
	let panel_ref: {close: jasmine.Spy; setResult: jasmine.Spy};
	let watched: Subject<EcashOperation>;

	const cedar = new EcashMint({
		id: 'cedar',
		urls: [],
		is_orchard: false,
		created_at: 0,
		info: {
			name: 'Cedar Mint',
			nuts: {nut4: {disabled: false, methods: []}, nut5: {disabled: false, methods: [{method: 'bolt11', unit: 'sat'}]}},
		},
	});
	const option: PaymentBolt11 = {
		kind: 'bolt11',
		request: 'lnbc21u1p5w8z3kpp5qqqsyqcyq5rqwzqfx7k2',
		amount_msat: 2_100_000,
		description: 'Coffee beans',
		created_at: 0,
		expires_at: 4_000_000_000,
		networks: ['mainnet'],
	};
	const quoteOf = (fee: Partial<OrchardEcashMeltQuoteFee> = {}): EcashMeltQuote =>
		new EcashMeltQuote({
			quote_id: 'melt-1',
			amount: 2100,
			expiry: null,
			balance: 12400,
			fees: [{fee: 42, total: 2142, sufficient: true, ...fee}],
		});
	const melt = (state: WalletOperationState, changes: Partial<EcashOperation> = {}): EcashOperation =>
		new EcashOperation({
			id: 'op-1',
			mint_id: 'cedar',
			type: WalletOperationType.Melt,
			state,
			unit: 'sat',
			amount: 2100,
			created_at: 0,
			updated_at: 0,
			...changes,
		});
	const text = (): string => fixture.nativeElement.textContent.replace(/\s+/g, ' ');
	const submit = (): HTMLButtonElement => fixture.nativeElement.querySelector('.ecash-pay-review-submit');

	beforeEach(async () => {
		watched = new Subject<EcashOperation>();
		ecash_service = {
			payMeltQuote: jasmine.createSpy('payMeltQuote').and.returnValue(of(melt(WalletOperationState.Executing))),
			finish: jasmine.createSpy('finish').and.returnValue(watched),
			newMeltQuote: jasmine.createSpy('newMeltQuote'),
		};
		panel_ref = {close: jasmine.createSpy('close'), setResult: jasmine.createSpy('setResult')};
		await TestBed.configureTestingModule({
			imports: [OrcEcashGeneralModule],
			providers: [
				{provide: EcashService, useValue: ecash_service},
				{provide: FormPanelRef, useValue: panel_ref},
				{provide: FormPanelMotionService, useValue: {go: (_nav: string, change: () => void) => change()}},
			],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashGeneralPayReviewComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('quote', quoteOf());
		fixture.componentRef.setInput('option', option);
		fixture.componentRef.setInput('mint', cedar);
		fixture.componentRef.setInput('unit', 'sat');
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('reviews the payment: where it goes, the most the fee could be, the total and the mint paying', () => {
		expect(text()).toContain('lnbc21u1p5...x7k2');
		expect(text()).toContain('Coffee beans');
		expect(text()).toContain('Max fee Up to');
		expect(text()).toContain('2,142');
		expect(text()).toContain('Cedar Mint');
		expect(submit().textContent).toContain('Pay');
		expect(submit().textContent).toContain('2,100');
	});

	it('says there is no fee when the mint charges none', () => {
		fixture.componentRef.setInput('quote', quoteOf({fee: 0, total: 2100}));
		fixture.detectChanges();
		expect(text()).toContain('No fee');
		expect(text()).not.toContain('Max fee');
	});

	it('holds a payment the mint holds too little for, offering another mint', () => {
		const change = jasmine.createSpy('change');
		component.change.subscribe(change);
		fixture.componentRef.setInput('quote', quoteOf({sufficient: false}));
		fixture.detectChanges();
		expect(text()).toContain('Not enough at this mint');
		expect(submit().disabled).toBeTrue();

		Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button'))
			.find((button) => button.textContent?.includes('Change mint'))!
			.click();
		expect(change).toHaveBeenCalled();
	});

	it('pays, telling the page as it starts and which payment may still run, and shows the receipt once the mint has paid it', () => {
		const moved = jasmine.createSpy('moved');
		component.moved.subscribe(moved);
		submit().click();
		fixture.detectChanges();
		expect(ecash_service.payMeltQuote).toHaveBeenCalledOnceWith({
			mint_id: 'cedar',
			method: 'bolt11',
			unit: 'sat',
			quote_id: 'melt-1',
			fee_index: null,
		});
		expect(panel_ref.setResult).toHaveBeenCalledWith({operation_id: 'op-1'});
		expect(moved).toHaveBeenCalledOnceWith(melt(WalletOperationState.Executing));
		expect(ecash_service.finish).toHaveBeenCalledOnceWith(melt(WalletOperationState.Executing));
		expect(text()).toContain('Paying…');
		expect(submit().disabled).toBeTrue();

		const paid = melt(WalletOperationState.Finalized, {fee: 3});
		watched.next(paid);
		fixture.detectChanges();
		expect(text()).toContain('Paid');
		expect(text()).toContain('Fee');
		expect(text()).toContain('2,103');
		expect(panel_ref.setResult).toHaveBeenCalledWith(false);
		expect(moved).toHaveBeenCalledTimes(2);
		expect(moved).toHaveBeenCalledWith(paid);

		submit().click();
		expect(panel_ref.close).toHaveBeenCalled();
	});

	it('shows the mint’s own words when the payment fails, and tries again with a fresh quote', () => {
		submit().click();
		watched.next(melt(WalletOperationState.Failed, {error: 'no route to destination'}));
		fixture.detectChanges();
		expect(text()).toContain('Payment failed');
		expect(text()).toContain('Cedar Mint said');
		expect(text()).toContain('no route to destination');

		ecash_service.newMeltQuote.and.returnValue(of(quoteOf({fee: 40, total: 2140})));
		submit().click();
		fixture.detectChanges();
		expect(ecash_service.newMeltQuote).toHaveBeenCalledOnceWith({
			mint_id: 'cedar',
			method: 'bolt11',
			unit: 'sat',
			request: option.request,
			amount_msat: null,
		});
		expect(text()).toContain('2,140');
		expect(submit().textContent).toContain('Pay');
	});

	it('tries again for the amount its quote asked when the request sets none', () => {
		fixture.componentRef.setInput('option', {...option, amount_msat: null});
		fixture.componentRef.setInput('quote', new EcashMeltQuote({...quoteOf(), amount_msat: 2_100_000}));
		submit().click();
		watched.next(melt(WalletOperationState.Failed, {error: 'no route to destination'}));
		ecash_service.newMeltQuote.and.returnValue(of(quoteOf()));
		component.onRetry();
		expect(ecash_service.newMeltQuote).toHaveBeenCalledOnceWith(jasmine.objectContaining({amount_msat: 2_100_000}));
	});

	it('shows every cent of a dollar amount, none of them dimmed as still to type', () => {
		fixture.componentRef.setInput('unit', 'usd');
		fixture.componentRef.setInput('quote', new EcashMeltQuote({...quoteOf(), amount: 110}));
		fixture.detectChanges();
		expect(component.amount_text()).toBe('1.10');
		expect(fixture.nativeElement.querySelector('.ecash-amount-char.ghost')).toBeNull();
	});

	it('says what the recipient gets when paying from another asset, and only then', () => {
		expect(text()).not.toContain('Recipient gets');

		fixture.componentRef.setInput('unit', 'usd');
		fixture.componentRef.setInput('quote', new EcashMeltQuote({...quoteOf(), amount: 199, balance: 2300}));
		fixture.detectChanges();
		expect(text()).toContain('Recipient gets');
		expect(text()).toContain('2,100');
	});

	it('shows no words for the mint when it gave no reason', () => {
		submit().click();
		watched.next(melt(WalletOperationState.Failed, {error: null}));
		fixture.detectChanges();
		expect(text()).toContain('Payment failed');
		expect(text()).not.toContain('Cedar Mint said');
		expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
	});

	it('keeps a refusal on the review, with nothing paid', () => {
		const details = 'Melt quote expired; get a new one';
		ecash_service.payMeltQuote.and.returnValue(
			throwError(() => new OrchardErrors([{message: 'EcashWalletError', extensions: {code: 70001, details}}])),
		);
		submit().click();
		fixture.detectChanges();
		expect(component.step()).toBe('review');
		expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(details);
		expect(panel_ref.setResult).toHaveBeenCalledWith(false);
	});
});
