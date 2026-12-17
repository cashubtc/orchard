/* Core Dependencies */
import {Test, TestingModule} from '@nestjs/testing';
import {getRepositoryToken} from '@nestjs/typeorm';
import {Logger} from '@nestjs/common';
import {expect} from '@jest/globals';
/* Vendor Dependencies */
import {DataSource} from 'typeorm';
import {DateTime} from 'luxon';
/* Application Dependencies */
import {LightningService} from '#server/modules/lightning/lightning/lightning.service';
import {BitcoinRpcService} from '#server/modules/bitcoin/rpc/btcrpc.service';
import {AnalyticsCheckpoint} from '#server/modules/analytics/analytics-checkpoint.entity';
import {ServiceKind} from '#server/modules/service-config/enums/service-config.enums';
import {ServiceLifecycleService} from '#server/modules/service-lifecycle/service-lifecycle.service';
/* Local Dependencies */
import {LightningAnalyticsService} from './lnanalytics.service.js';
import {LightningAnalytics} from './lnanalytics.entity.js';

describe('LightningAnalyticsService', () => {
	let service: LightningAnalyticsService;
	let lightningService: jest.Mocked<LightningService>;
	let checkpointRepository: {findOne: jest.Mock; upsert: jest.Mock};
	let analyticsRepository: {upsert: jest.Mock};
	let serviceLifecycleService: ServiceLifecycleService;

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				LightningAnalyticsService,
				ServiceLifecycleService,
				{
					provide: getRepositoryToken(LightningAnalytics),
					useValue: {find: jest.fn(), findOne: jest.fn(), count: jest.fn(), upsert: jest.fn()},
				},
				{
					provide: getRepositoryToken(AnalyticsCheckpoint),
					useValue: {findOne: jest.fn(), upsert: jest.fn()},
				},
				{
					provide: DataSource,
					useValue: {transaction: jest.fn()},
				},
				{
					provide: LightningService,
					useValue: {
						isConfigured: jest.fn().mockReturnValue(false),
						getLightningInfo: jest.fn(),
						getChannels: jest.fn(),
						getClosedChannels: jest.fn(),
						getTransactions: jest.fn(),
						getPayments: jest.fn(),
						getInvoices: jest.fn(),
						getForwards: jest.fn(),
					},
				},
				{
					provide: BitcoinRpcService,
					useValue: {isConfigured: jest.fn().mockReturnValue(false), getTransaction: jest.fn()},
				},
			],
		}).compile();

		service = module.get<LightningAnalyticsService>(LightningAnalyticsService);
		lightningService = module.get(LightningService);
		checkpointRepository = module.get(getRepositoryToken(AnalyticsCheckpoint));
		analyticsRepository = module.get(getRepositoryToken(LightningAnalytics));
		serviceLifecycleService = module.get(ServiceLifecycleService);
	});

	describe('restart', () => {
		const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

		/** Scopes the checkpoint reads were made under */
		function checkpointScopes(): string[] {
			return checkpointRepository.findOne.mock.calls.map(([options]) => options.where.scope);
		}

		beforeEach(() => {
			jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
			lightningService.isConfigured.mockReturnValue(true);
			lightningService.getChannels.mockResolvedValue([]);
			lightningService.getClosedChannels.mockResolvedValue([]);
			lightningService.getTransactions.mockResolvedValue([]);
			lightningService.getPayments.mockResolvedValue({data: []} as any);
			lightningService.getInvoices.mockResolvedValue({data: []} as any);
			lightningService.getForwards.mockResolvedValue({data: []} as any);
		});

		it('drains a running backfill before the client goes, then backfills the new node', async () => {
			let release_batch: () => void = () => undefined;
			lightningService.getLightningInfo.mockResolvedValueOnce({identity_pubkey: 'node-a'} as any);
			lightningService.getPayments.mockReturnValueOnce(new Promise((resolve) => (release_batch = () => resolve({data: []} as any))));
			service.onApplicationBootstrap();
			await settle();
			expect(service.getBackfillStatus().is_running).toBe(true);

			let restarted = false;
			const swap = jest.fn(async () => {
				lightningService.getLightningInfo.mockResolvedValue({identity_pubkey: 'node-b'} as any);
				await service.runStreamingBackfill();
			});
			const restart = serviceLifecycleService.restart(ServiceKind.lightning, swap).then(() => (restarted = true));
			await settle();
			expect(restarted).toBe(false);

			release_batch();
			await restart;
			expect(swap).toHaveBeenCalledTimes(1);
			expect(lightningService.getInvoices).not.toHaveBeenCalled();
			await settle();
			expect(checkpointScopes().filter((scope) => scope === 'node-b')).toHaveLength(3);
			expect(checkpointRepository.upsert.mock.calls.every(([row]) => row.scope === 'node-b')).toBe(true);
			expect(service.getBackfillStatus()).toMatchObject({is_running: false, streams_completed: 3, errors: 0});
		});

		it.each(['resolves', 'rejects'])(
			'backfills the new node past a run that never settled, and ignores that run when it %s late',
			async (outcome) => {
				jest.useFakeTimers({doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask', 'Date']});
				try {
					let release_batch: (result: any) => void = () => undefined;
					let fail_batch: (error: Error) => void = () => undefined;
					lightningService.getLightningInfo.mockResolvedValueOnce({identity_pubkey: 'node-a'} as any);
					lightningService.getPayments.mockReturnValueOnce(
						new Promise((resolve, reject) => {
							release_batch = resolve;
							fail_batch = reject;
						}),
					);
					service.onApplicationBootstrap();
					await settle();

					let restarted = false;
					lightningService.getLightningInfo.mockResolvedValue({identity_pubkey: 'node-b'} as any);
					const restart = serviceLifecycleService.restart(ServiceKind.lightning).then(() => (restarted = true));
					await settle();
					expect(restarted).toBe(false);
					await jest.advanceTimersByTimeAsync(5_000);
					await restart;
					await settle();
					const node_b_status = {is_running: false, total_streams: 3, streams_completed: 3, errors: 0};
					expect(service.getBackfillStatus()).toEqual(node_b_status);

					const two_hours_ago = DateTime.utc().minus({hours: 2}).toUnixInteger();
					if (outcome === 'resolves') {
						release_batch({
							data: [
								{status: 'succeeded', value_msat: '1000', fee_msat: '0', asset_balances: [], creation_time: two_hours_ago},
							],
						});
					} else {
						fail_batch(new Error('node-a went away'));
					}
					await settle();
					expect(analyticsRepository.upsert).not.toHaveBeenCalled();
					expect(checkpointRepository.upsert).not.toHaveBeenCalled();
					expect(service.getBackfillStatus()).toEqual(node_b_status);

					await service.rescanRecentRecords();
					expect(checkpointRepository.upsert.mock.calls.map(([row]) => row.scope)).toEqual(['node-b', 'node-b', 'node-b']);
					expect(service.getBackfillStatus()).toEqual(node_b_status);
				} finally {
					jest.useRealTimers();
				}
			},
		);

		it('discards a node identity fetched across a restart', async () => {
			let answer: (info: any) => void = () => undefined;
			lightningService.getLightningInfo.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
			const stale_read = service.hasAnyCachedData();
			lightningService.isConfigured.mockReturnValue(false);
			await serviceLifecycleService.restart(ServiceKind.lightning);
			answer({identity_pubkey: 'node-a'});
			await expect(stale_read).rejects.toThrow('service configuration change');
		});

		it('starts no backfill once lightning is no longer configured', async () => {
			lightningService.isConfigured.mockReturnValue(false);
			await serviceLifecycleService.restart(ServiceKind.lightning);
			await settle();
			expect(lightningService.getLightningInfo).not.toHaveBeenCalled();
			expect(service.getBackfillStatus().is_running).toBe(false);
		});
	});

	it('should be defined', () => {
		expect(service).toBeDefined();
	});

	it('returns backfill status with is_running false by default', () => {
		const status = service.getBackfillStatus();

		expect(status).toBeDefined();
		expect(status.is_running).toBe(false);
	});

	it('skips auto-backfill when lightning is not configured', async () => {
		lightningService.isConfigured.mockReturnValue(false);

		await service.onApplicationBootstrap();

		expect(lightningService.getChannels).not.toHaveBeenCalled();
	});
});
