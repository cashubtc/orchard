/* Native Dependencies */
import {UR_BYTES_PREFIX} from '@client/modules/ur/constants/ur.constants';
import {encodeUrBytewords} from '@client/modules/ur/helpers/bytewords.helpers';
import {encodeUrCborBytes, encodeUrCborPart} from '@client/modules/ur/helpers/cbor.helpers';
import {getUrCrc32} from '@client/modules/ur/helpers/crc32.helpers';
import {chooseUrFragments, findUrFragmentLength, mixUrFragments, partitionUrMessage} from '@client/modules/ur/helpers/fountain.helpers';

/** Shortest fragment a message is cut into, in bytes */
const UR_MIN_FRAGMENT_LENGTH = 10;

/** Bytes as a `bytes` UR (BCR-2020-005): one part when they fit, else endless fountain-coded parts */
export class UrEncoder {
	private readonly message: Uint8Array;
	private readonly checksum: number;
	private readonly fragments: Uint8Array[];
	private seq_num = 0;

	/** The UR carries the bytes as a CBOR byte string, cut into fragments of at most max_fragment_length bytes */
	constructor(bytes: Uint8Array, max_fragment_length: number) {
		this.message = encodeUrCborBytes(bytes);
		this.checksum = getUrCrc32(this.message);
		this.fragments = partitionUrMessage(
			this.message,
			findUrFragmentLength(this.message.length, UR_MIN_FRAGMENT_LENGTH, max_fragment_length),
		);
	}

	/** How many fragments the message is cut into */
	public get parts(): number {
		return this.fragments.length;
	}

	/** Which fragment's turn the last part took, from 0; the fountain mixes after the first run keep cycling */
	public get part(): number {
		return Math.max(this.seq_num - 1, 0) % this.fragments.length;
	}

	/** The next part to show: `ur:bytes/<message>` when it fits one, else `ur:bytes/<seq_num>-<seq_len>/<part>` */
	public nextPart(): string {
		this.seq_num += 1;
		const seq_len = this.fragments.length;
		if (seq_len === 1) return `${UR_BYTES_PREFIX}${encodeUrBytewords(this.message)}`;
		const part = encodeUrCborPart({
			seq_num: this.seq_num,
			seq_len,
			message_length: this.message.length,
			checksum: this.checksum,
			data: mixUrFragments(this.fragments, chooseUrFragments(this.seq_num, seq_len, this.checksum)),
		});
		return `${UR_BYTES_PREFIX}${this.seq_num}-${seq_len}/${encodeUrBytewords(part)}`;
	}
}
