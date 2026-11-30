/** One part of a multipart UR: its place in the run, what it belongs to, and the fragments it carries XORed together */
export type UrPart = {
	seq_num: number;
	seq_len: number;
	message_length: number;
	checksum: number;
	data: Uint8Array;
};
