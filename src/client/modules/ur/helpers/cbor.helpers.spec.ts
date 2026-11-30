/* Vendor Dependencies */
import {bytesToHex} from '@noble/hashes/utils.js';
/* Local Dependencies */
import {encodeUrCborBytes, encodeUrCborPart} from './cbor.helpers';

describe('UR CBOR', () => {
	it('wraps bytes in a byte string head of the shortest length', () => {
		expect(bytesToHex(encodeUrCborBytes(Uint8Array.of(1, 2)))).toBe('420102');
		expect(bytesToHex(encodeUrCborBytes(new Uint8Array(256)).subarray(0, 3))).toBe('590100');
	});

	it('encodes a part as the five-item array the UR reference reads', () => {
		const part = {seq_num: 12, seq_len: 8, message_length: 100, checksum: 0x12345678, data: Uint8Array.of(1, 5, 3, 3, 5)};
		expect(bytesToHex(encodeUrCborPart(part))).toBe('850c0818641a12345678450105030305');
	});
});
