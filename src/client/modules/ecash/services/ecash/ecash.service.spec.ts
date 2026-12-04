/* Core Dependencies */
import {TestBed} from '@angular/core/testing';
/* Vendor Dependencies */
import {of} from 'rxjs';
/* Application Dependencies */
import {ApiSocketService} from '@client/modules/api/services/api-socket/api-socket.service';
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

	it('finishes an operation as it came when it already ended, else watches it past executing and pending until it does', () => {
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
				{ecash_operation_watch: operation(WalletOperationState.Finalized)},
			),
		);
		const seen: WalletOperationState[] = [];
		service.finish(new EcashOperation(operation(WalletOperationState.Finalized))).subscribe((ended) => seen.push(ended.state));
		expect(subscribe_spy).not.toHaveBeenCalled();

		service.finish(new EcashOperation(operation(WalletOperationState.Executing))).subscribe((ended) => seen.push(ended.state));
		expect(subscribe_spy).toHaveBeenCalledTimes(1);
		expect(seen).toEqual([WalletOperationState.Finalized, WalletOperationState.Failed]);
	});
});
