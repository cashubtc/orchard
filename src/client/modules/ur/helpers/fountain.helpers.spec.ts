/* Vendor Dependencies */
import {bytesToHex, utf8ToBytes} from '@noble/hashes/utils.js';
/* Native Dependencies */
import {UrXoshiro256} from '@client/modules/ur/classes/ur-xoshiro256.class';
/* Local Dependencies */
import {getUrCrc32} from './crc32.helpers';
import {chooseUrDegree, chooseUrFragments, findUrFragmentLength, mixUrFragments, partitionUrMessage, shuffleUr} from './fountain.helpers';

describe('UR fountain', () => {
	/** The UR reference's test message: bytes drawn from a generator seeded with "Wolf" */
	function makeMessage(length: number): Uint8Array {
		const random = new UrXoshiro256(utf8ToBytes('Wolf'));
		return Uint8Array.from({length}, () => random.nextInt(0, 255));
	}

	it('finds the fragment length that needs the fewest fragments', () => {
		expect(findUrFragmentLength(12345, 1005, 1955)).toBe(1764);
		expect(findUrFragmentLength(12345, 1005, 30000)).toBe(12345);
		expect(findUrFragmentLength(1024, 10, 100)).toBe(94);
	});

	it('cuts a message into fragments, padding the last with zeros', () => {
		const fragments = partitionUrMessage(makeMessage(1024), 94);
		expect(fragments.length).toBe(11);
		expect(bytesToHex(fragments[0])).toBe(
			'916ec65cf77cadf55cd7f9cda1a1030026ddd42e905b77adc36e4f2d3ccba44f7f04f2de44f42d84c374a0e149136f25b01852545961d55f7f7a8cde6d0e2ec43f' +
				'3b2dcb644a2209e8c9e34af5c4747984a5e873c9cf5f965e25ee29039f',
		);
		expect(bytesToHex(fragments[10])).toBe(
			'170010067e2e75ebe2d2904aeb1f89d5dc98cd4a6f2faaa8be6d03354c990fd895a97feb54668473e9d942bb99e196d897e8f1b01625cf48a7b78d249bb4985c06' +
				'5aa8cd1402ed2ba1b6f908f63dcd84b66425df00000000000000000000',
		);
	});

	it('XORs fragments together like the UR reference', () => {
		const message = makeMessage(20);
		const fragments = [message.subarray(0, 10), message.subarray(10)];
		expect(bytesToHex(mixUrFragments(fragments, [0, 1]))).toBe('68a367fdf47c8b2888f9');
		expect(mixUrFragments(fragments, [0])).toEqual(fragments[0]);
	});

	it('shuffles like the UR reference', () => {
		const random = new UrXoshiro256(utf8ToBytes('Wolf'));
		const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
		expect(Array.from({length: 10}, () => shuffleUr(values, random))).toEqual([
			[6, 4, 9, 3, 10, 5, 7, 8, 1, 2],
			[10, 8, 6, 5, 1, 2, 3, 9, 7, 4],
			[6, 4, 5, 8, 9, 3, 2, 1, 7, 10],
			[7, 3, 5, 1, 10, 9, 4, 8, 2, 6],
			[8, 5, 7, 10, 2, 1, 4, 3, 9, 6],
			[4, 3, 5, 6, 10, 2, 7, 8, 9, 1],
			[5, 1, 3, 9, 4, 6, 2, 10, 7, 8],
			[2, 1, 10, 8, 9, 4, 7, 6, 3, 5],
			[6, 7, 10, 4, 8, 9, 2, 3, 1, 5],
			[10, 2, 1, 7, 9, 5, 6, 3, 4, 8],
		]);
	});

	it('chooses how many fragments to mix like the UR reference', () => {
		const degrees = Array.from({length: 200}, (_, index) => chooseUrDegree(11, new UrXoshiro256(utf8ToBytes(`Wolf-${index + 1}`))));
		expect(degrees).toEqual([
			11, 3, 6, 5, 2, 1, 2, 11, 1, 3, 9, 10, 10, 4, 2, 1, 1, 2, 1, 1, 5, 2, 4, 10, 3, 2, 1, 1, 3, 11, 2, 6, 2, 9, 9, 2, 6, 7, 2, 5, 2,
			4, 3, 1, 6, 11, 2, 11, 3, 1, 6, 3, 1, 4, 5, 3, 6, 1, 1, 3, 1, 2, 2, 1, 4, 5, 1, 1, 9, 1, 1, 6, 4, 1, 5, 1, 2, 2, 3, 1, 1, 5, 2,
			6, 1, 7, 11, 1, 8, 1, 5, 1, 1, 2, 2, 6, 4, 10, 1, 2, 5, 5, 5, 1, 1, 4, 1, 1, 1, 3, 5, 5, 5, 1, 4, 3, 3, 5, 1, 11, 3, 2, 8, 1, 2,
			1, 1, 4, 5, 2, 1, 1, 1, 5, 6, 11, 10, 7, 4, 7, 1, 5, 3, 1, 1, 9, 1, 2, 5, 5, 2, 2, 3, 10, 1, 3, 2, 3, 3, 1, 1, 2, 1, 3, 2, 2, 1,
			3, 8, 4, 1, 11, 6, 3, 1, 1, 1, 1, 1, 3, 1, 2, 1, 10, 1, 1, 8, 2, 7, 1, 2, 1, 9, 2, 10, 2, 1, 3, 4, 10,
		]);
	});

	it('chooses the fragments each part mixes like the UR reference: pure parts first, then seeded mixes', () => {
		const checksum = getUrCrc32(makeMessage(1024));
		const chosen = Array.from({length: 30}, (_, index) => chooseUrFragments(index + 1, 11, checksum).sort((a, b) => a - b));
		expect(chosen).toEqual([
			[0],
			[1],
			[2],
			[3],
			[4],
			[5],
			[6],
			[7],
			[8],
			[9],
			[10],
			[9],
			[2, 5, 6, 8, 9, 10],
			[8],
			[1, 5],
			[1],
			[0, 2, 4, 5, 8, 10],
			[5],
			[2],
			[2],
			[0, 1, 3, 4, 5, 7, 9, 10],
			[0, 1, 2, 3, 5, 6, 8, 9, 10],
			[0, 2, 4, 5, 7, 8, 9, 10],
			[3, 5],
			[4],
			[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
			[0, 1, 3, 4, 5, 6, 7, 9, 10],
			[6],
			[5, 6],
			[7],
		]);
	});
});
