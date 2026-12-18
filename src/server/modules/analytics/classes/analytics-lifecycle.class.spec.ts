/* Core Dependencies */
import {expect} from '@jest/globals';
/* Local Dependencies */
import {AnalyticsLifecycle} from './analytics-lifecycle.class.js';

describe('AnalyticsLifecycle', () => {
	it('waits for running work on pause and refuses new work until resumed', async () => {
		const lifecycle = new AnalyticsLifecycle();
		let finish: () => void = () => undefined;
		const running = lifecycle.run(() => new Promise<void>((resolve) => (finish = resolve)));
		let drained = false;
		const pause = lifecycle.pause().then(() => (drained = true));
		await Promise.resolve();
		expect(drained).toBe(false);

		const next = jest.fn(async () => undefined);
		await lifecycle.run(next);
		expect(next).not.toHaveBeenCalled();
		expect(() => lifecycle.assertActive()).toThrow('service configuration change');

		finish();
		await running;
		await pause;
		expect(drained).toBe(true);

		lifecycle.resume();
		expect(() => lifecycle.assertActive()).not.toThrow();
		await lifecycle.run(next);
		expect(next).toHaveBeenCalledTimes(1);
	});

	it('stops waiting for work that never settles, and refuses its late writes', async () => {
		jest.useFakeTimers();
		const lifecycle = new AnalyticsLifecycle();
		let finish: () => void = () => undefined;
		const running = lifecycle.run(async () => {
			await new Promise<void>((resolve) => (finish = resolve));
			lifecycle.assertActive();
		});
		const pause = lifecycle.pause();
		await jest.advanceTimersByTimeAsync(5_000);
		jest.useRealTimers();
		await expect(pause).resolves.toBeUndefined();
		lifecycle.resume();

		finish();
		await expect(running).rejects.toThrow('service configuration change');
		expect(() => lifecycle.assertActive()).not.toThrow();
	});

	it('drains work that fails', async () => {
		const lifecycle = new AnalyticsLifecycle();
		const failing = lifecycle.run(async () => {
			throw new Error('boom');
		});
		await expect(failing).rejects.toThrow('boom');
		await expect(lifecycle.pause()).resolves.toBeUndefined();
	});

	it('discards a load that settles across a restart', async () => {
		const lifecycle = new AnalyticsLifecycle();
		await expect(lifecycle.load(async () => 'node-a')).resolves.toBe('node-a');
		let answer: (value: string) => void = () => undefined;
		const stale = lifecycle.load(() => new Promise<string>((resolve) => (answer = resolve)));
		lifecycle.resume();
		answer('node-a');
		await expect(stale).rejects.toThrow('service configuration change');
	});
});
