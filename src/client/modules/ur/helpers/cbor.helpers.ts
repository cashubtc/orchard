/* Vendor Dependencies */
import {concatBytes, createView} from '@noble/hashes/utils.js';
/* Native Dependencies */
import {UrPart} from '@client/modules/ur/types/ur.types';

/** CBOR major types a UR uses (RFC 8949 §3.1) */
const CBOR_UNSIGNED = 0;
const CBOR_BYTES = 2;
const CBOR_ARRAY = 4;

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
