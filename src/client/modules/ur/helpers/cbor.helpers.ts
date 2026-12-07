/* Vendor Dependencies */
import {concatBytes, createView} from '@noble/hashes/utils.js';
/* Native Dependencies */
import {UrPart} from '@client/modules/ur/types/ur.types';

/** CBOR major types a UR uses (RFC 8949 §3.1) */
const CBOR_UNSIGNED = 0;
const CBOR_BYTES = 2;
const CBOR_ARRAY = 4;
/** Bytes that follow a head carrying its argument, by the head's additional info */
const CBOR_ARGUMENT_BYTES: Readonly<Record<number, number>> = {24: 1, 25: 2, 26: 4};

/** Bytes as a CBOR byte string, the message a `bytes` UR carries */
export function encodeUrCborBytes(bytes: Uint8Array): Uint8Array {
	return concatBytes(encodeCborHead(CBOR_BYTES, bytes.length), bytes);
}

/** A multipart UR part as its CBOR array: sequence number, part count, message length, checksum, fragment */
export function encodeUrCborPart(part: UrPart): Uint8Array {
	return concatBytes(
		encodeCborHead(CBOR_ARRAY, 5),
		encodeCborHead(CBOR_UNSIGNED, part.seq_num),
		encodeCborHead(CBOR_UNSIGNED, part.seq_len),
		encodeCborHead(CBOR_UNSIGNED, part.message_length),
		encodeCborHead(CBOR_UNSIGNED, part.checksum),
		encodeUrCborBytes(part.data),
	);
}

/** The bytes a CBOR byte string carries; null unless the whole input is one */
export function decodeUrCborBytes(cbor: Uint8Array): Uint8Array | null {
	const head = readCborHead(cbor, 0);
	if (!head || head.major_type !== CBOR_BYTES || head.end + head.argument !== cbor.length) return null;
	return cbor.subarray(head.end, head.end + head.argument);
}

/** A multipart UR part from its CBOR array; null unless the whole input is one */
export function decodeUrCborPart(cbor: Uint8Array): UrPart | null {
	const array = readCborHead(cbor, 0);
	if (!array || array.major_type !== CBOR_ARRAY || array.argument !== 5) return null;
	const numbers: number[] = [];
	let offset = array.end;
	for (let index = 0; index < 4; index++) {
		const head = readCborHead(cbor, offset);
		if (!head || head.major_type !== CBOR_UNSIGNED) return null;
		numbers.push(head.argument);
		offset = head.end;
	}
	const data = decodeUrCborBytes(cbor.subarray(offset));
	if (!data) return null;
	const [seq_num, seq_len, message_length, checksum] = numbers;
	return {seq_num, seq_len, message_length, checksum, data};
}

/** A CBOR head at an offset: its major type, its argument up to 32 bits, and where the head ends */
function readCborHead(cbor: Uint8Array, offset: number): {major_type: number; argument: number; end: number} | null {
	if (offset >= cbor.length) return null;
	const major_type = cbor[offset] >> 5;
	const info = cbor[offset] & 0x1f;
	if (info < 24) return {major_type, argument: info, end: offset + 1};
	const size = CBOR_ARGUMENT_BYTES[info];
	if (size === undefined || offset + 1 + size > cbor.length) return null;
	let argument = 0;
	for (let index = 1; index <= size; index++) argument = argument * 0x100 + cbor[offset + index];
	return {major_type, argument, end: offset + 1 + size};
}

/** A CBOR head: the major type with its argument in the shortest form, up to 32 bits */
function encodeCborHead(major_type: number, argument: number): Uint8Array {
	const type = major_type << 5;
	if (argument < 24) return Uint8Array.of(type | argument);
	if (argument < 0x100) return Uint8Array.of(type | 24, argument);
	if (argument < 0x10000) return Uint8Array.of(type | 25, argument >> 8, argument & 0xff);
	const head = Uint8Array.of(type | 26, 0, 0, 0, 0);
	createView(head).setUint32(1, argument);
	return head;
}
