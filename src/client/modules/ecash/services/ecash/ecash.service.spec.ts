/* Core Dependencies */
import {TestBed, fakeAsync, tick} from '@angular/core/testing';
/* Vendor Dependencies */
import {Observable, defer, of, throwError} from 'rxjs';
/* Application Dependencies */
import {ApiSocketService} from '@client/modules/api/services/api-socket/api-socket.service';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
/* Native Dependencies */
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
/* Shared Dependencies */
import {OrchardEcashOperation, WalletOperationState, WalletOperationType} from '@shared/generated.types';
/* Local Dependencies */
import {EcashService} from './ecash.service';
import {ECASH_OPERATION_WATCH_SUBSCRIPTION} from './ecash.queries';

describe('EcashService', () => {
	let service: EcashService;

	beforeEach(() => {
		TestBed.configureTestingModule({});
		service = TestBed.inject(EcashService);
	});

	it('should be created', () => {
		expect(service).toBeTruthy();
	});

	it('watches an operation by id, as an EcashOperation', () => {
		const operation: OrchardEcashOperation = {
			id: 'op-1',
			mint_id: 'mint-1',
			type: WalletOperationType.Melt,
			state: WalletOperationState.Pending,
			unit: 'sat',
			amount: 2100,
			created_at: 0,
			updated_at: 0,
		};
		const subscribe_spy = spyOn(TestBed.inject(ApiSocketService), 'subscribe').and.returnValue(of({ecash_operation_watch: operation}));
		const seen: EcashOperation[] = [];
		service.watchOperation('op-1').subscribe((watched) => seen.push(watched));
		expect(subscribe_spy).toHaveBeenCalledWith(ECASH_OPERATION_WATCH_SUBSCRIPTION, {id: 'op-1'});
		expect(seen).toEqual([new EcashOperation(operation)]);
	});

	it('picks a watch back up after its socket drops, backing off, and ends it on a refusal', fakeAsync(() => {
		const operation: OrchardEcashOperation = {
			id: 'op-1',
			mint_id: 'mint-1',
			type: WalletOperationType.Receive,
			state: WalletOperationState.Executing,
			unit: 'sat',
			amount: 2100,
			created_at: 0,
			updated_at: 0,
		};
		const refused = new OrchardErrors([{message: 'EcashWalletError', extensions: {code: 120001, details: 'Operation not found'}}]);
		let replies: Observable<unknown>[] = [throwError(() => new Error('socket closed')), of({ecash_operation_watch: operation})];
		let opened = 0;
		spyOn(TestBed.inject(ApiSocketService), 'subscribe').and.returnValue(defer(() => replies[opened++]));
		const seen: EcashOperation[] = [];
		service.watchOperation('op-1').subscribe((watched) => seen.push(watched));
		tick(999);
		expect(opened).toBe(1);
		tick(1);
		expect(opened).toBe(2);
		expect(seen).toEqual([new EcashOperation(operation)]);

		replies = [throwError(() => refused)];
		opened = 0;
		let failure: unknown;
		service.watchOperation('op-1').subscribe({error: (error) => (failure = error)});
		tick(30_000);
		expect(opened).toBe(1);
		expect(failure).toBe(refused);
	}));

	it('watches an operation until it stops executing, once', () => {
		const operation = (state: WalletOperationState): {ecash_operation_watch: OrchardEcashOperation} => ({
			ecash_operation_watch: {
				id: 'op-1',
				mint_id: 'mint-1',
				type: WalletOperationType.Send,
				state,
				unit: 'sat',
				amount: 2100,
				created_at: 0,
				updated_at: 0,
			},
		});
		spyOn(TestBed.inject(ApiSocketService), 'subscribe').and.returnValue(
			of(
				operation(WalletOperationState.Executing),
				operation(WalletOperationState.Pending),
				operation(WalletOperationState.Finalized),
			),
		);
		const seen: WalletOperationState[] = [];
		service.watchSettled('op-1').subscribe((settled) => seen.push(settled.state));
		expect(seen).toEqual([WalletOperationState.Pending]);
	});

	it('settles an operation as it came when it already has, else watches it until it does', () => {
		const operation = (state: WalletOperationState): OrchardEcashOperation => ({
			id: 'op-1',
			mint_id: 'mint-1',
			type: WalletOperationType.Send,
			state,
			unit: 'sat',
			amount: 2100,
			created_at: 0,
			updated_at: 0,
		});
		const subscribe_spy = spyOn(TestBed.inject(ApiSocketService), 'subscribe').and.returnValue(
			of({ecash_operation_watch: operation(WalletOperationState.Pending)}),
		);
		const seen: WalletOperationState[] = [];
		service.settle(new EcashOperation(operation(WalletOperationState.Finalized))).subscribe((settled) => seen.push(settled.state));
		expect(subscribe_spy).not.toHaveBeenCalled();

		service.settle(new EcashOperation(operation(WalletOperationState.Executing))).subscribe((settled) => seen.push(settled.state));
		expect(subscribe_spy).toHaveBeenCalledTimes(1);
		expect(seen).toEqual([WalletOperationState.Finalized, WalletOperationState.Pending]);
	});

	it('follows an operation as it came when it already ended, else through each change its watch sees until it does', () => {
		const operation = (state: WalletOperationState): OrchardEcashOperation => ({
			id: 'op-1',
			mint_id: 'mint-1',
			type: WalletOperationType.Melt,
			state,
			unit: 'sat',
			amount: 2100,
			created_at: 0,
			updated_at: 0,
		});
		const subscribe_spy = spyOn(TestBed.inject(ApiSocketService), 'subscribe').and.returnValue(
			of(
				{ecash_operation_watch: operation(WalletOperationState.Executing)},
				{ecash_operation_watch: operation(WalletOperationState.Pending)},
				{ecash_operation_watch: operation(WalletOperationState.Failed)},
			),
		);
		const seen: WalletOperationState[] = [];
		service.follow(new EcashOperation(operation(WalletOperationState.Finalized))).subscribe((update) => seen.push(update.state));
		expect(subscribe_spy).not.toHaveBeenCalled();

		service.follow(new EcashOperation(operation(WalletOperationState.Executing))).subscribe((update) => seen.push(update.state));
		expect(subscribe_spy).toHaveBeenCalledTimes(1);
		expect(seen).toEqual([
			WalletOperationState.Finalized,
			WalletOperationState.Executing,
			WalletOperationState.Pending,
			WalletOperationState.Failed,
		]);
	});
});
