/* Vendor Dependencies */
import {utf8ToBytes} from '@noble/hashes/utils.js';
/* Native Dependencies */
import {getUrCrc32} from '@client/modules/ur/helpers/crc32.helpers';
/* Local Dependencies */
import {UrXoshiro256} from './ur-xoshiro256.class';

describe('UrXoshiro256', () => {
	it('draws the UR reference sequence from a text seed', () => {
		const random = new UrXoshiro256(utf8ToBytes('Wolf'));
		expect(Array.from({length: 100}, () => Number(random.next() % 100n))).toEqual([
			42, 81, 85, 8, 82, 84, 76, 73, 70, 88, 2, 74, 40, 48, 77, 54, 88, 7, 5, 88, 37, 25, 82, 13, 69, 59, 30, 39, 11, 82, 19, 99, 45,
			87, 30, 15, 32, 22, 89, 44, 92, 77, 29, 78, 4, 92, 44, 68, 92, 69, 1, 42, 89, 50, 37, 84, 63, 34, 32, 3, 17, 62, 40, 98, 82, 89,
			24, 43, 85, 39, 15, 3, 99, 29, 20, 42, 27, 10, 85, 66, 50, 35, 69, 70, 70, 74, 30, 13, 72, 54, 11, 5, 70, 55, 91, 52, 10, 43,
			43, 52,
		]);
	});

	it('draws the UR reference sequence from a checksum seed', () => {
		const seed = new Uint8Array(4);
		new DataView(seed.buffer).setUint32(0, getUrCrc32(utf8ToBytes('Wolf')));
		const random = new UrXoshiro256(seed);
		expect(Array.from({length: 100}, () => Number(random.next() % 100n))).toEqual([
			88, 44, 94, 74, 0, 99, 7, 77, 68, 35, 47, 78, 19, 21, 50, 15, 42, 36, 91, 11, 85, 39, 64, 22, 57, 11, 25, 12, 1, 91, 17, 75, 29,
			47, 88, 11, 68, 58, 27, 65, 21, 54, 47, 54, 73, 83, 23, 58, 75, 27, 26, 15, 60, 36, 30, 21, 55, 57, 77, 76, 75, 47, 53, 76, 9,
			91, 14, 69, 3, 95, 11, 73, 20, 99, 68, 61, 3, 98, 36, 98, 56, 65, 14, 80, 74, 57, 63, 68, 51, 56, 24, 39, 53, 80, 57, 51, 81, 3,
			1, 30,
		]);
	});

	it('draws integers in a range like the UR reference', () => {
		const random = new UrXoshiro256(utf8ToBytes('Wolf'));
		expect(Array.from({length: 100}, () => random.nextInt(1, 10))).toEqual([
			6, 5, 8, 4, 10, 5, 7, 10, 4, 9, 10, 9, 7, 7, 1, 1, 2, 9, 9, 2, 6, 4, 5, 7, 8, 5, 4, 2, 3, 8, 7, 4, 5, 1, 10, 9, 3, 10, 2, 6, 8,
			5, 7, 9, 3, 1, 5, 2, 7, 1, 4, 4, 4, 4, 9, 4, 5, 5, 6, 9, 5, 1, 2, 8, 3, 3, 2, 8, 4, 3, 2, 1, 10, 8, 9, 3, 10, 8, 5, 5, 6, 7, 10,
			5, 8, 9, 4, 6, 4, 2, 10, 2, 1, 7, 9, 6, 7, 4, 2, 5,
		]);
	});
});
