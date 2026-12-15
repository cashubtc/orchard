/* Core Dependencies */
import {expect} from '@jest/globals';
/* Local Dependencies */
import {CashuWalletKeyedQueue} from './cashu-wallet-keyed-queue.class.js';

describe('CashuWalletKeyedQueue', () => {
	let queue: CashuWalletKeyedQueue;

	/** Work that finishes only when released, recording when it starts */
	const held = (log: string[], name: string) => {
		let release!: () => void;
		const done = new Promise<void>((resolve) => (release = resolve));
		const work = async () => {
			log.push(`start ${name}`);
			await done;
			return name;
		};
		return {work, release};
	};

	/** Lets every queued step run */
	const flush = () => new Promise((resolve) => setImmediate(resolve));

	beforeEach(() => {
		queue = new CashuWalletKeyedQueue();
	});

	it('runs work under one key in order, the next going ahead after one that failed', async () => {
		const log: string[] = [];
		const first = held(log, 'first');
		const running = queue.run('wallet', first.work);
		const failing = queue.run('wallet', async () => {
			log.push('start failing');
			throw new Error('refused');
		});
		const last = queue.run('wallet', async () => {
			log.push('start last');
			return 'last';
		});
		await flush();
		expect(log).toEqual(['start first']);
		first.release();
		await expect(running).resolves.toBe('first');
		await expect(failing).rejects.toThrow('refused');
		await expect(last).resolves.toBe('last');
		expect(log).toEqual(['start first', 'start failing', 'start last']);
	});

	it('runs work under different keys side by side, and forgets a key once its work settles', async () => {
		const log: string[] = [];
		const one = held(log, 'one');
		const two = held(log, 'two');
		const both = [queue.run('mint-1', one.work), queue.run('mint-2', two.work)];
		await flush();
		expect(log).toEqual(['start one', 'start two']);
		one.release();
		two.release();
		await expect(Promise.all(both)).resolves.toEqual(['one', 'two']);
		await flush();
		expect(queue['running'].size).toBe(0);
	});
});
