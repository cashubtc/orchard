/* Core Dependencies */
import type {Signal} from '@angular/core';
/* Application Dependencies */
import {GraphicStatusState} from '@client/modules/graphic/types/graphic-status.types';
import type {MintReserves} from '@client/modules/mint/classes/mint-reserves.class';
import type {CashuMethodDisplay} from '@client/modules/cashu/types/cashu.types';
/* Native Dependencies */
import type {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import type {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import type {EcashMintStatus} from '@client/modules/ecash/classes/ecash-mint-status.class';
import type {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
import type {EcashMintQuote} from '@client/modules/ecash/classes/ecash-mint-quote.class';
import type {EcashSeed} from '@client/modules/ecash/classes/ecash-seed.class';
/* Shared Dependencies */
import type {MutationEcash_Melt_Quote_NewArgs} from '@shared/generated.types';

/** One character of a typed amount; ghosts are the zeros still to be typed */
export type EcashAmountChar = {
	char: string;
	ghost: boolean;
};

/** One character of a counting balance, in a cell as wide as its widest glyph so the number holds still */
export type EcashBalanceCell = {
	char: string;
	width: number;
};

/** A mint's status pill, with the reason it is unreachable */
export type EcashMintStatusPill = {
	state: GraphicStatusState;
	text: string;
	error: string | null;
};

/** The least and most an amount may be, in base units; null where there's no bound */
export type EcashAmountLimits = {
	min: number | null;
	max: number | null;
};

/** The amount a melt quote is asked for: onchain in the unit, Lightning in msat */
export type EcashPayAmountArgs = Pick<MutationEcash_Melt_Quote_NewArgs, 'amount' | 'amount_msat'>;

/** What the issue panel reads from the wallet page, live, and the unit it opens in */
export type EcashIssuePanelData = {
	mint: EcashMint;
	reserves: Signal<MintReserves | null>;
	status: Signal<EcashMintStatusPill>;
	balances: Signal<EcashBalance[]>;
	unit: string | null;
};

/** Which way ecash moves through the send and receive panel */
export type EcashDirection = 'send' | 'receive';

/** A way to send or receive: auto detects it from a paste, ecash is a token, the rest are payment methods */
export type EcashMethod = 'auto' | 'ecash' | 'bolt11' | 'bolt12' | 'onchain';

/** How a method shows: its chip label and icon, a short title, what it does each way, and the title of the screen showing what payers pay to; null where it doesn't apply */
export type EcashMethodDisplay = CashuMethodDisplay & {
	title: string;
	receive: string | null;
	send: string;
	request_title: string | null;
	reusable: boolean;
	amount: 'required' | 'optional' | 'none' | null;
};

/** What the send and receive panel reads from the wallet page, live, the unit the page shows, and the calls that tell the page ecash moved */
export type EcashSendReceivePanelData = {
	direction: EcashDirection;
	mints: Signal<EcashMint[]>;
	balances: Signal<EcashBalance[]>;
	unit: string | null;
	/** A send reopened from activity, shown on its token */
	sent: EcashOperation | null;
	/** A token pasted into Pay to, which Receive opens on */
	token: string | null;
	changed: (operation: EcashOperation) => void;
	/** A new mint quote for payers to pay, which the page follows until its ecash lands */
	quoted: (quote: EcashMintQuote) => void;
	failed: () => void;
	receive: (token?: string) => void;
	issue: (() => void) | null;
	add_url: (() => void) | null;
};

/** What the send or receive panel leaves running as it closes: whether a send or receive may be, or the operation it was still finishing, a reclaim or a payment */
export type EcashSendReceivePanelResult = boolean | {operation_id: string};

/** The mint and unit a send takes ecash from */
export type EcashSendSource = {
	mint: EcashMint;
	unit: string;
};

/** The mint and unit a receive by a payment method lands in */
export type EcashReceiveTarget = {
	mint: EcashMint;
	unit: string;
};

/** What landed in the wallet, for the Received screen; a reclaim also says what the token held and what someone claimed first */
export type EcashReceived = {
	amount: number | null;
	unit: string;
	reclaim: {token: number; claimed: number} | null;
};

/** What a preview request found: the preview, or the server's reason there's none */
export type EcashPreviewCheck<T> = {preview: T; error: null} | {preview: null; error: string};

/** What the add-mint panel reads from the wallet page, live */
export type EcashMintAddPanelData = {
	mints: Signal<EcashMint[]>;
};

/** What a wallet mint's panel reads from the wallet page, live, and hands back after a refresh so the page reloads */
export type EcashMintViewPanelData = {
	mint: Signal<EcashMint>;
	status: Signal<EcashMintStatusPill>;
	checked_at: Signal<number | null>;
	balances: Signal<EcashBalance[]>;
	refreshed: (status: EcashMintStatus) => void;
};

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

/** A protocol feature and whether a mint offers it */
export type EcashMintFeature = {
	label: string;
	nut: string;
	supported: boolean;
};

/** Where an operation stands: settled, still running, or given up */
export type EcashActivityProgress = 'done' | 'open' | 'failed';

/** One operation laid out for its activity row */
export type EcashActivityRow = {
	operation: EcashOperation;
	time: string;
	title: string;
	subtitle: string | null;
	method: CashuMethodDisplay;
	progress: EcashActivityProgress;
	sign: '+' | '−' | null;
	pill: string | null;
	/** What the row shows moving, none for a sent token that came back whole */
	amount: number | null;
	amount_oracle: number | null;
};

/** Operations from one day, or from one month once they are over a week old */
export type EcashActivityGroup = {
	key: string;
	label: string;
	rows: EcashActivityRow[];
};
