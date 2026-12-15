/* Native Dependencies */
import type {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import type {EcashSeed} from '@client/modules/ecash/classes/ecash-seed.class';

/** One character of a counting balance, in a cell as wide as its widest glyph so the number holds still */
export type EcashBalanceCell = {
	char: string;
	width: number;
};

/** Which way ecash moves through the send and receive panel */
export type EcashDirection = 'send' | 'receive';

/** What the backup panel reads from its host: the seed's backup status and the mints a restore needs */
export type EcashBackupPanelData = {
	seed: EcashSeed | null;
	mints: EcashMint[];
};

/** What a page linking to the wallet asks it to open on arrival, and in which unit */
export type EcashWalletIntent = {
	open: EcashDirection | 'issue' | 'backup';
	unit: string;
};
