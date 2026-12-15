/* Local Dependencies */
import {UrXoshiro256} from './ur-xoshiro256.class';

/** Vose's alias method over weights, built in the UR reference's exact order so seeded draws pick what it picks */
export class UrRandomSampler {
	private readonly probabilities: number[];
	private readonly aliases: number[];

	constructor(weights: number[]) {
		const count = weights.length;
		const total = weights.reduce((sum, weight) => sum + weight, 0);
		const scaled = weights.map((weight) => (weight * count) / total);
		const small: number[] = [];
		const large: number[] = [];
		for (let index = count - 1; index >= 0; index--) (scaled[index] < 1 ? small : large).push(index);

		this.probabilities = new Array<number>(count).fill(0);
		this.aliases = new Array<number>(count).fill(0);
		while (small.length > 0 && large.length > 0) {
			const less = small.pop() as number;
			const more = large.pop() as number;
			this.probabilities[less] = scaled[less];
			this.aliases[less] = more;
			scaled[more] += scaled[less] - 1;
			(scaled[more] < 1 ? small : large).push(more);
		}
		for (const index of [...large, ...small]) this.probabilities[index] = 1;
	}

	/** An index drawn by weight, from two of the generator's numbers */
	public next(random: UrXoshiro256): number {
		const column = Math.floor(this.probabilities.length * random.nextDouble());
		return random.nextDouble() < this.probabilities[column] ? column : this.aliases[column];
	}
}
