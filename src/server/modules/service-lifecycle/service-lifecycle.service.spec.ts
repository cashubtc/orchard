/* Core Dependencies */
import {expect} from '@jest/globals';
import {Logger} from '@nestjs/common';
/* Application Dependencies */
import {ServiceKind} from '#server/modules/service-config/enums/service-config.enums';
/* Local Dependencies */
import {ServiceLifecycleService} from './service-lifecycle.service.js';

describe('ServiceLifecycleService', () => {
	let service: ServiceLifecycleService;
	let calls: string[];
	let error_log: jest.SpiedFunction<Logger['error']>;

	/** A handler that records its steps under a name */
	function track(name: string, order: number) {
		return {name, order, stop: () => void calls.push(`stop:${name}`), start: () => void calls.push(`start:${name}`)};
	}

	beforeEach(() => {
		service = new ServiceLifecycleService();
		calls = [];
		error_log = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
	});

	afterEach(() => {
		error_log.mockRestore();
	});

	it('stops in descending order, swaps, then starts in ascending order', async () => {
		service.register(ServiceKind.lightning, track('client', 10));
		service.register(ServiceKind.lightning, track('analytics', 30));
		service.register(ServiceKind.lightning, track('backend', 0));
		await service.restart(ServiceKind.lightning, () => void calls.push('swap'));
		expect(calls).toEqual([
			'stop:analytics',
			'stop:client',
			'stop:backend',
			'swap',
			'start:backend',
			'start:client',
			'start:analytics',
		]);
	});

	it('restarts only the named service and skips missing steps', async () => {
		service.register(ServiceKind.mint, {name: 'cache', order: 20, start: () => void calls.push('start:cache')});
		service.register(ServiceKind.bitcoin, track('bitcoin', 10));
		await service.restart(ServiceKind.mint);
		expect(calls).toEqual(['start:cache']);
	});

	it('runs restarts one at a time', async () => {
		let release: () => void = () => undefined;
		service.register(ServiceKind.bitcoin, {
			name: 'slow',
			order: 0,
			stop: () => new Promise<void>((resolve) => (release = resolve)),
		});
		service.register(ServiceKind.mint, track('mint', 0));
		const first = service.restart(ServiceKind.bitcoin);
		const second = service.restart(ServiceKind.mint);
		await new Promise((resolve) => setImmediate(resolve));
		expect(calls).toEqual([]);
		release();
		await Promise.all([first, second]);
		expect(calls).toEqual(['stop:mint', 'start:mint']);
	});

	it('runs the starts after a failed swap, rejects the caller, and runs the next queued restart', async () => {
		service.register(ServiceKind.bitcoin, track('bitcoin', 0));
		const failed = service.restart(ServiceKind.bitcoin, () => {
			throw new Error('swap failed');
		});
		const rejection = failed.then(
			() => null,
			(error: Error) => ({message: error.message, calls: [...calls]}),
		);
		const next = service.restart(ServiceKind.bitcoin);
		await expect(rejection).resolves.toEqual({message: 'swap failed', calls: ['stop:bitcoin', 'start:bitcoin']});
		await expect(next).resolves.toBeUndefined();
		expect(calls).toEqual(['stop:bitcoin', 'start:bitcoin', 'stop:bitcoin', 'start:bitcoin']);
	});

	it('logs a failing handler and runs the rest', async () => {
		service.register(ServiceKind.lightning, {
			name: 'Broken',
			order: 10,
			stop: () => {
				throw new Error('close failed');
			},
			start: async () => {
				throw new Error('bad cert');
			},
		});
		service.register(ServiceKind.lightning, track('backend', 0));
		service.register(ServiceKind.lightning, track('analytics', 30));
		await expect(service.restart(ServiceKind.lightning)).resolves.toBeUndefined();
		expect(calls).toEqual(['stop:analytics', 'stop:backend', 'start:backend', 'start:analytics']);
		expect(error_log).toHaveBeenCalledWith('lightning restart: Broken stop failed: close failed');
		expect(error_log).toHaveBeenCalledWith('lightning restart: Broken start failed: bad cert');
	});

	it('keeps the first start error of the latest restart per service', async () => {
		let fail = true;
		service.register(ServiceKind.mint, {
			name: 'First',
			order: 0,
			start: () => {
				if (fail) throw new Error('first');
			},
		});
		service.register(ServiceKind.mint, {
			name: 'Second',
			order: 10,
			start: () => {
				if (fail) throw 'second';
			},
		});
		expect(service.getStartError(ServiceKind.mint)).toBeNull();
		await service.restart(ServiceKind.mint);
		expect(service.getStartError(ServiceKind.mint)?.message).toBe('first');
		expect(service.getStartError(ServiceKind.bitcoin)).toBeNull();
		fail = false;
		await service.restart(ServiceKind.mint);
		expect(service.getStartError(ServiceKind.mint)).toBeNull();
	});
});
