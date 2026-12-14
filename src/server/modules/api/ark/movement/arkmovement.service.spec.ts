/* Core Dependencies */
import {Test, TestingModule} from '@nestjs/testing';
import {expect} from '@jest/globals';
/* Application Dependencies */
import {ArkService} from '#server/modules/ark/ark/ark.service';
import {ErrorService} from '#server/modules/error/error.service';
import {OrchardErrorCode} from '#server/modules/error/error.types';
import {OrchardApiError} from '#server/modules/graphql/classes/orchard-error.class';
import type {ArkMovement} from '#server/modules/ark/ark/ark.types';
/* Local Dependencies */
import {ArkMovementService} from './arkmovement.service.js';

const movement = (id: number, name: string, kind: string, created_at: string): ArkMovement => ({
	id,
	status: 'successful',
	subsystem: {name, kind},
	intended_balance_sat: 1000,
	effective_balance_sat: 990,
	offchain_fee_sat: 10,
	sent_to: [],
	received_on: [{destination: {type: 'invoice', value: 'lntbs1'}, amount_sat: 1000}],
	input_vtxos: ['a'],
	output_vtxos: ['b', 'c'],
	exited_vtxos: [],
	time: {created_at, updated_at: created_at, completed_at: null},
});

describe('ArkMovementService', () => {
	let arkMovementService: ArkMovementService;
	let arkService: jest.Mocked<ArkService>;
	let errorService: jest.Mocked<ErrorService>;

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				ArkMovementService,
				{provide: ArkService, useValue: {getMovements: jest.fn(), getVtxos: jest.fn()}},
				{provide: ErrorService, useValue: {resolveError: jest.fn()}},
			],
		}).compile();

		arkMovementService = module.get<ArkMovementService>(ArkMovementService);
		arkService = module.get(ArkService);
		errorService = module.get(ErrorService);
	});

	it('should be defined', () => {
		expect(arkMovementService).toBeDefined();
	});

	it('returns movements newest first with destinations and VTXO counts', async () => {
		arkService.getMovements.mockResolvedValue([
			movement(1, 'bark.board', 'board', '2026-12-14T10:00:00Z'),
			movement(2, 'bark.lightning_receive', 'receive', '2026-12-14T11:00:00Z'),
		]);
		const result = await arkMovementService.getArkMovements('TAG', true);
		expect(result.map((m) => m.id)).toEqual([2, 1]);
		expect(result[0].received_on[0]).toMatchObject({type: 'invoice', value: 'lntbs1', amount_sat: 1000});
		expect(result[0].input_vtxo_count).toBe(1);
		expect(result[0].output_vtxo_count).toBe(2);
		expect(result[0].created_at).toBe(Date.UTC(2026, 11, 14, 11) / 1000);
		expect(result[0].completed_at).toBeNull();
	});

	it('leaves out refreshes when include_refresh is false', async () => {
		arkService.getMovements.mockResolvedValue([
			movement(1, 'bark.round', 'refresh', '2026-12-14T10:00:00Z'),
			movement(2, 'bark.lightning_send', 'send', '2026-12-14T11:00:00Z'),
		]);
		const without = await arkMovementService.getArkMovements('TAG', false);
		expect(without.map((m) => m.subsystem)).toEqual(['bark.lightning_send']);
		const all = await arkMovementService.getArkMovements('TAG', true);
		expect(all).toHaveLength(2);
	});

	it('returns VTXOs soonest expiry first', async () => {
		arkService.getVtxos.mockResolvedValue([
			{id: 'b', amount_sat: 2, expiry_height: 300, policy_type: 'pubkey', chain_anchor: 'x', state: {type: 'spendable'}},
			{id: 'a', amount_sat: 1, expiry_height: 200, policy_type: 'pubkey', chain_anchor: 'x', state: {type: 'spendable'}},
		]);
		const result = await arkMovementService.getArkVtxos('TAG', false);
		expect(result.map((v) => v.id)).toEqual(['a', 'b']);
		expect(result[0].state).toBe('spendable');
		expect(result[0].exit_depth).toBeNull();
	});

	it('wraps errors via resolveError and throws OrchardApiError', async () => {
		arkService.getMovements.mockRejectedValue(new Error('boom'));
		errorService.resolveError.mockReturnValue({code: OrchardErrorCode.ArkRpcActionError});
		await expect(arkMovementService.getArkMovements('TAG', true)).rejects.toBeInstanceOf(OrchardApiError);
	});
});
