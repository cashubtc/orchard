/* Vendor Dependencies */
import {createView} from '@noble/hashes/utils.js';
/* Native Dependencies */
import {UrXoshiro256} from '@client/modules/ur/classes/ur-xoshiro256.class';
import {UrRandomSampler} from '@client/modules/ur/classes/ur-random-sampler.class';

/** The fragment length that cuts a message into the fewest fragments no longer than max_length, never below min_length */
export function findUrFragmentLength(message_length: number, min_length: number, max_length: number): number {
	const max_count = Math.max(1, Math.floor(message_length / min_length));
	for (let count = 1; count < max_count; count++) {
		const fragment_length = Math.ceil(message_length / count);
		if (fragment_length <= max_length) return fragment_length;
	}
	return Math.ceil(message_length / max_count);
}

/** The message cut into fragments of the length, the last padded with zeros */
export function partitionUrMessage(message: Uint8Array, fragment_length: number): Uint8Array[] {
	const fragments: Uint8Array[] = [];
	for (let start = 0; start < message.length; start += fragment_length) {
		const fragment = new Uint8Array(fragment_length);
		fragment.set(message.subarray(start, start + fragment_length));
		fragments.push(fragment);
	}
	return fragments;
}

/** The fragments at the indexes XORed together */
export function mixUrFragments(fragments: Uint8Array[], indexes: number[]): Uint8Array {
	const mixed = new Uint8Array(fragments[0].length);
	for (const index of indexes) {
		const fragment = fragments[index];
		for (let offset = 0; offset < mixed.length; offset++) mixed[offset] ^= fragment[offset];
	}
	return mixed;
}

/** The fragment indexes a part mixes: its own fragment for the first seq_len parts, then a choice seeded by the part and message */
export function chooseUrFragments(seq_num: number, seq_len: number, checksum: number): number[] {
	if (seq_num <= seq_len) return [seq_num - 1];
	const seed = new Uint8Array(8);
	const view = createView(seed);
	view.setUint32(0, seq_num);
	view.setUint32(4, checksum);
	const random = new UrXoshiro256(seed);
	const degree = chooseUrDegree(seq_len, random);
	const indexes = Array.from({length: seq_len}, (_, index) => index);
	return shuffleUr(indexes, random).slice(0, degree);
}

/** How many fragments a mixed part combines, from 1 to seq_len, weighted towards few */
export function chooseUrDegree(seq_len: number, random: UrXoshiro256): number {
	const weights = Array.from({length: seq_len}, (_, index) => 1 / (index + 1));
	return new UrRandomSampler(weights).next(random) + 1;
}

/** The items in the order the generator draws them */
export function shuffleUr<T>(items: T[], random: UrXoshiro256): T[] {
	const remaining = [...items];
	const shuffled: T[] = [];
	while (remaining.length > 0) shuffled.push(...remaining.splice(random.nextInt(0, remaining.length - 1), 1));
	return shuffled;
}
