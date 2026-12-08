/* Vendor Dependencies */
import {concatBytes} from '@noble/hashes/utils.js';
/* Native Dependencies */
import {UR_BYTES_PREFIX} from '@client/modules/ur/constants/ur.constants';
import {decodeUrBytewords} from '@client/modules/ur/helpers/bytewords.helpers';
import {decodeUrCborBytes, decodeUrCborPart} from '@client/modules/ur/helpers/cbor.helpers';
import {getUrCrc32} from '@client/modules/ur/helpers/crc32.helpers';
import {chooseUrFragments, mixUrFragments} from '@client/modules/ur/helpers/fountain.helpers';
import {UrMixedPart, UrRun} from '@client/modules/ur/types/ur.types';

const UR_SEQUENCE = /^(\d+)-(\d+)$/;
/** Most parts a real code splits into; 150 KB at the 150-byte fragments animated codes here use */
const UR_MAX_PARTS = 1000;

/** A `bytes` UR read back part by part (BCR-2020-005): a single part at once, a multipart one once its fountain gives every fragment */
export class UrDecoder {
	private run: UrRun | null = null;
	private readonly fragments = new Map<number, Uint8Array>();
	private mixed = new Map<string, UrMixedPart>();
	private bytes: Uint8Array | null = null;

	/** Whether scanned text is a `bytes` UR part, in any case */
	static isUr(text: string): boolean {
		return text.trim().toLowerCase().startsWith(UR_BYTES_PREFIX);
	}

	/** How many fragments the message is cut into; 0 until a part of a multipart UR is read */
	public get parts(): number {
		return this.run?.seq_len ?? 0;
	}

	/** The fragments known so far, by index */
	public get known(): number[] {
		return [...this.fragments.keys()];
	}

	/** The bytes the UR carries, once every fragment is in and they check out */
	public get result(): Uint8Array | null {
		return this.bytes;
	}

	/** Reads one scanned part; false when it isn't a sound part of this UR, as a part of another one never is */
	public receive(text: string): boolean {
		if (this.bytes || !UrDecoder.isUr(text)) return false;
		const path = text.trim().toLowerCase().slice(UR_BYTES_PREFIX.length).split('/');
		if (path.length === 1) return this.receiveSingle(path[0]);
		return path.length === 2 && this.receiveMultipart(path[0], path[1]);
	}

	/** A UR that fits one part: its message at once, unless a multipart one is being read */
	private receiveSingle(body: string): boolean {
		const message = this.run ? null : decodeUrBytewords(body);
		const bytes = message && decodeUrCborBytes(message);
		if (!bytes) return false;
		this.bytes = bytes;
		return true;
	}

	/** One part of a run, checked on its own (no more parts than a real code or its message splits into) and against the parts before it, then fed to the fountain */
	private receiveMultipart(sequence: string, body: string): boolean {
		const match = UR_SEQUENCE.exec(sequence);
		const cbor = decodeUrBytewords(body);
		const part = cbor && decodeUrCborPart(cbor);
		if (!match || !part || part.seq_num < 1 || part.seq_len < 1 || part.seq_len > UR_MAX_PARTS) return false;
		if (part.seq_num !== Number(match[1]) || part.seq_len !== Number(match[2])) return false;
		const {seq_len, message_length, checksum, data} = part;
		if (seq_len !== Math.ceil(message_length / data.length)) return false;
		const run = this.run;
		const other_run =
			run !== null &&
			(run.seq_len !== seq_len ||
				run.message_length !== message_length ||
				run.checksum !== checksum ||
				run.fragment_length !== data.length);
		if (other_run) return false;
		this.run = {seq_len, message_length, checksum, fragment_length: data.length};
		this.learn({indexes: chooseUrFragments(part.seq_num, seq_len, checksum), data});
		return true;
	}

	/** Feeds a part to the fountain: a lone fragment is known, a mix waits until what it mixes is reduced to one; a run that failed its check drops the rest */
	private learn(incoming: UrMixedPart): void {
		const queue = [incoming];
		while (queue.length > 0 && this.run && !this.bytes) {
			const part = queue.shift() as UrMixedPart;
			if (part.indexes.length === 1) this.learnFragment(part, queue);
			else this.learnMix(part, queue);
		}
	}

	/** A fragment on its own: known, and taken out of every mix holding it */
	private learnFragment(part: UrMixedPart, queue: UrMixedPart[]): void {
		const [index] = part.indexes;
		if (this.fragments.has(index)) return;
		this.fragments.set(index, part.data);
		if (this.fragments.size === this.run!.seq_len) return this.finish();
		this.reduceMixesBy(part, queue);
	}

	/** A mix: reduced by every known fragment and smaller mix, then kept or, down to one fragment, queued as known */
	private learnMix(part: UrMixedPart, queue: UrMixedPart[]): void {
		if (this.mixed.has(UrDecoder.keyOf(part))) return;
		let reduced = part;
		for (const [index, data] of this.fragments) reduced = UrDecoder.reduce(reduced, {indexes: [index], data});
		for (const mix of this.mixed.values()) reduced = UrDecoder.reduce(reduced, mix);
		if (reduced.indexes.length === 1) return void queue.push(reduced);
		this.reduceMixesBy(reduced, queue);
		this.mixed.set(UrDecoder.keyOf(reduced), reduced);
	}

	/** Takes a part out of every mix holding all of it; a mix left with one fragment is queued as known */
	private reduceMixesBy(part: UrMixedPart, queue: UrMixedPart[]): void {
		const kept = new Map<string, UrMixedPart>();
		for (const mix of this.mixed.values()) {
			const reduced = UrDecoder.reduce(mix, part);
			if (reduced.indexes.length === 1) queue.push(reduced);
			else kept.set(UrDecoder.keyOf(reduced), reduced);
		}
		this.mixed = kept;
	}

	/** Joins the fragments into the message and checks it; one that doesn't check out starts the run again */
	private finish(): void {
		const run = this.run!;
		const message = concatBytes(...Array.from({length: run.seq_len}, (_, index) => this.fragments.get(index)!)).subarray(
			0,
			run.message_length,
		);
		const bytes = getUrCrc32(message) === run.checksum ? decodeUrCborBytes(message) : null;
		if (bytes) return void (this.bytes = bytes);
		this.run = null;
		this.fragments.clear();
		this.mixed.clear();
	}

	/** A mix with a smaller one taken out when it holds all of it; otherwise as it was */
	private static reduce(mix: UrMixedPart, by: UrMixedPart): UrMixedPart {
		if (by.indexes.length >= mix.indexes.length || !by.indexes.every((index) => mix.indexes.includes(index))) return mix;
		return {indexes: mix.indexes.filter((index) => !by.indexes.includes(index)), data: mixUrFragments([mix.data, by.data], [0, 1])};
	}

	/** A mix's fragments, as a key that finds it again */
	private static keyOf(part: UrMixedPart): string {
		return [...part.indexes].sort((a, b) => a - b).join(',');
	}
}
