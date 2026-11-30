/* Vendor Dependencies */
import {utf8ToBytes} from '@noble/hashes/utils.js';
/* Local Dependencies */
import {getUrCrc32} from './crc32.helpers';

describe('UR CRC-32', () => {
	it('matches the UR reference checksums', () => {
		expect(getUrCrc32(utf8ToBytes('Hello, world!'))).toBe(0xebe6c6e6);
		expect(getUrCrc32(utf8ToBytes('Wolf'))).toBe(0x598c84dc);
	});
});
