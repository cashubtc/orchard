/* Vendor Dependencies */
import {utf8ToBytes} from '@noble/hashes/utils.js';
/* Native Dependencies */
import {encodeUrBytewords} from '@client/modules/ur/helpers/bytewords.helpers';
import {encodeUrCborBytes, encodeUrCborPart} from '@client/modules/ur/helpers/cbor.helpers';
import {getUrCrc32} from '@client/modules/ur/helpers/crc32.helpers';
import {chooseUrFragments, findUrFragmentLength, mixUrFragments, partitionUrMessage} from '@client/modules/ur/helpers/fountain.helpers';
/* Local Dependencies */
import {UrDecoder} from './ur-decoder.class';
import {UrEncoder} from './ur-encoder.class';
import {UrXoshiro256} from './ur-xoshiro256.class';

describe('UrDecoder', () => {
	/** The UR reference's test message: bytes drawn from a generator seeded with "Wolf" */
	function makeMessage(length: number): Uint8Array {
		const random = new UrXoshiro256(utf8ToBytes('Wolf'));
		return Uint8Array.from({length}, () => random.nextInt(0, 255));
	}

	/** A part mixing the given fragments, from a run whose joined message fails the checksum it carries, as a crafted code's would */
	function makeCorruptPart(message: Uint8Array, indexes: number[]): string {
		const cbor = encodeUrCborBytes(message);
		const checksum = getUrCrc32(cbor) ^ 1;
		const fragments = partitionUrMessage(cbor, findUrFragmentLength(cbor.length, 10, 30));
		const seq_len = fragments.length;
		const chosen = (seq_num: number): string => [...chooseUrFragments(seq_num, seq_len, checksum)].sort((a, b) => a - b).join();
		let seq_num = 1;
		while (seq_num < 1000 && chosen(seq_num) !== indexes.join()) seq_num++;
		const data = mixUrFragments(fragments, chooseUrFragments(seq_num, seq_len, checksum));
		const part = encodeUrCborPart({seq_num, seq_len, message_length: cbor.length, checksum, data});
		return `ur:bytes/${seq_num}-${seq_len}/${encodeUrBytewords(part)}`;
	}

	/** Feeds parts until the decoder has the message, giving up after a limit; how many it took */
	function decode(decoder: UrDecoder, parts: () => string, limit: number): number {
		for (let count = 1; count <= limit; count++) {
			decoder.receive(parts());
			if (decoder.result) return count;
		}
		return -1;
	}

	it('tells a bytes UR from other scanned text, in any case', () => {
		expect(['ur:bytes/1-9/lpad', 'UR:BYTES/HDEY', 'lnbc1', 'ur:crypto-psbt/x'].map(UrDecoder.isUr)).toEqual([true, true, false, false]);
	});

	it('reads a single-part UR at once', () => {
		const message = makeMessage(50);
		const decoder = new UrDecoder();
		expect(decoder.receive(new UrEncoder(message, 100).nextPart())).toBeTrue();
		expect(decoder.result).toEqual(message);
	});

	it('reads a run from its pure fragments, counting each as it comes, in upper case as animated codes show it', () => {
		const message = makeMessage(256);
		const encoder = new UrEncoder(message, 30);
		const decoder = new UrDecoder();
		decoder.receive(encoder.nextPart().toUpperCase());
		decoder.receive(encoder.nextPart().toUpperCase());
		expect([decoder.parts, decoder.known, decoder.result]).toEqual([9, [0, 1], null]);
		expect(decode(decoder, () => encoder.nextPart().toUpperCase(), 7)).toBe(7);
		expect(decoder.result).toEqual(message);
	});

	it('reads a run from fountain mixes alone, as when the pure fragments were missed', () => {
		const message = makeMessage(1024);
		const encoder = new UrEncoder(message, 100);
		for (let index = 0; index < encoder.parts; index++) encoder.nextPart();
		const decoder = new UrDecoder();
		expect(decode(decoder, () => encoder.nextPart(), encoder.parts * 4)).toBeGreaterThan(0);
		expect(decoder.result).toEqual(message);
	});

	it('reads a run with every other part missed', () => {
		const message = utf8ToBytes('cashuB'.padEnd(900, 'x'));
		const encoder = new UrEncoder(message, 150);
		const decoder = new UrDecoder();
		const skipping = (): string => (encoder.nextPart(), encoder.nextPart());
		expect(decode(decoder, skipping, encoder.parts * 4)).toBeGreaterThan(0);
		expect(decoder.result).toEqual(message);
	});

	it('drops a run whose joined message fails its checksum, with fragments still left to learn', () => {
		const message = makeMessage(80);
		const parts = [[0, 1], [0, 2], [1, 2], [0]].map((indexes) => makeCorruptPart(message, indexes));
		const decoder = new UrDecoder();
		expect(() => parts.forEach((part) => decoder.receive(part))).not.toThrow();
		expect([decoder.result, decoder.parts]).toEqual([null, 0]);
	});

	it('refuses text that is no sound part of the run it is reading', () => {
		const encoder = new UrEncoder(makeMessage(256), 30);
		const first = encoder.nextPart();
		const decoder = new UrDecoder();
		expect(decoder.receive(first)).toBeTrue();
		expect(decoder.receive(new UrEncoder(makeMessage(300), 30).nextPart())).toBeFalse();
		expect(decoder.receive(`${first.slice(0, -1)}${first.endsWith('a') ? 'e' : 'a'}`)).toBeFalse();
		const misnumbered = 'ur:bytes/2-8/lpaoascfadaxcywenbpljkhdcagwdpfnsboxgwlbaawzuefywkdplrsrjynbvygabwjldapfcsgmghhkhstlrdcxaefz';
		expect(decoder.receive(misnumbered)).toBeFalse();
		expect(decoder.receive('lnbc1fake')).toBeFalse();
		expect(decoder.known).toEqual([0]);
	});

	it('refuses a part claiming more parts than a real code would, or than its message splits into', () => {
		const part = (seq_len: number, message_length: number): string => {
			const data = new Uint8Array(30);
			const cbor = encodeUrCborPart({seq_num: 1, seq_len, message_length, checksum: 1, data});
			return `ur:bytes/1-${seq_len}/${encodeUrBytewords(cbor)}`;
		};
		const decoder = new UrDecoder();
		expect(decoder.receive(part(1_001, 30 * 1_001))).toBeFalse();
		expect(decoder.receive(part(2, 300))).toBeFalse();
		expect(decoder.parts).toBe(0);
		expect(decoder.receive(part(10, 300))).toBeTrue();
		expect(decoder.parts).toBe(10);
	});
});
