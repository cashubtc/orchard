/** CRC-32 remainders for each byte value (IEEE 802.3, reflected polynomial) */
const CRC32_TABLE = buildCrc32Table();

/** CRC-32 of the bytes as an unsigned integer, the checksum URs and Bytewords carry */
export function getUrCrc32(bytes: Uint8Array): number {
	let crc = 0xffffffff;
	for (const byte of bytes) crc = CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
	return (crc ^ 0xffffffff) >>> 0;
}

/** The remainder table, built once */
function buildCrc32Table(): Uint32Array {
	const table = new Uint32Array(256);
	for (let value = 0; value < 256; value++) {
		let remainder = value;
		for (let bit = 0; bit < 8; bit++) remainder = remainder & 1 ? 0xedb88320 ^ (remainder >>> 1) : remainder >>> 1;
		table[value] = remainder;
	}
	return table;
}
