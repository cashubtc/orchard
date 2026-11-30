/* Vendor Dependencies */
import {sha256} from '@noble/hashes/sha2.js';
import {createView} from '@noble/hashes/utils.js';

const UINT64_MASK = (1n << 64n) - 1n;
const UINT64_RANGE = 2 ** 64;

/** xoshiro256** seeded with the SHA-256 of a seed, the generator UR fountain codes draw their mixes from */
export class UrXoshiro256 {
	private readonly state: bigint[];

	constructor(seed: Uint8Array) {
		const digest = createView(sha256(seed));
		this.state = [0, 8, 16, 24].map((offset) => digest.getBigUint64(offset));
	}

	/** The next 64-bit output */
	public next(): bigint {
		const [s0, s1, s2, s3] = this.state;
		const result = (rotateLeft((s1 * 5n) & UINT64_MASK, 7n) * 9n) & UINT64_MASK;
		const next2 = s2 ^ s0 ^ ((s1 << 17n) & UINT64_MASK);
		const next3 = s3 ^ s1;
		this.state[0] = s0 ^ next3;
		this.state[1] = s1 ^ s2 ^ s0;
		this.state[2] = next2;
		this.state[3] = rotateLeft(next3, 45n);
		return result;
	}

	/** A number in [0, 1) */
	public nextDouble(): number {
		return Number(this.next()) / UINT64_RANGE;
	}

	/** An integer from low to high, both included */
	public nextInt(low: number, high: number): number {
		return Math.floor(this.nextDouble() * (high - low + 1)) + low;
	}
}

/** A 64-bit value rotated left */
function rotateLeft(value: bigint, bits: bigint): bigint {
	return ((value << bits) | (value >> (64n - bits))) & UINT64_MASK;
}
