/* Vendor Dependencies */
import {utf8ToBytes} from '@noble/hashes/utils.js';
/* Local Dependencies */
import {UrRandomSampler} from './ur-random-sampler.class';
import {UrXoshiro256} from './ur-xoshiro256.class';

describe('UrRandomSampler', () => {
	it('draws by weight exactly as the UR reference does', () => {
		const sampler = new UrRandomSampler([1, 2, 4, 8]);
		const random = new UrXoshiro256(utf8ToBytes('Wolf'));
		expect(Array.from({length: 100}, () => sampler.next(random))).toEqual([
			3, 3, 3, 3, 3, 3, 3, 0, 2, 3, 3, 3, 3, 1, 2, 2, 1, 3, 3, 2, 3, 3, 1, 1, 2, 1, 1, 3, 1, 3, 1, 2, 0, 2, 1, 0, 3, 3, 3, 1, 3, 3, 3,
			3, 1, 3, 2, 3, 2, 2, 3, 3, 3, 3, 2, 3, 3, 0, 3, 3, 3, 3, 1, 2, 3, 3, 2, 2, 2, 1, 2, 2, 1, 2, 3, 1, 3, 0, 3, 2, 3, 3, 3, 3, 3, 3,
			3, 3, 2, 3, 1, 3, 3, 2, 0, 2, 2, 3, 1, 1,
		]);
	});
});
