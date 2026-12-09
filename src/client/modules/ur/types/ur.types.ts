/** What every part of one multipart UR shares */
export type UrRun = {
	seq_len: number;
	message_length: number;
	checksum: number;
	fragment_length: number;
};

/** Fragments XORed together, by index; one index is a fragment on its own */
export type UrMixedPart = {
	indexes: number[];
	data: Uint8Array;
};

/** One part of a multipart UR: its place in the run, what it belongs to, and the fragments it carries XORed together */
export type UrPart = {
	seq_num: number;
	seq_len: number;
	message_length: number;
	checksum: number;
	data: Uint8Array;
};
