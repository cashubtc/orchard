/** Friendly names for the subsystems Bark records movements under */
const SUBSYSTEM_LABELS: Readonly<Record<string, string>> = {
	'bark.round': 'Refresh',
	'bark.arkoor': 'Ark payment',
	'bark.board': 'Board',
	'bark.offboard': 'Offboard',
	'bark.lightning_send': 'Lightning send',
	'bark.lightning_receive': 'Lightning receive',
	'bark.exit': 'Exit',
};

/** Kinds that read better than their subsystem's name */
const KIND_LABELS: Readonly<Record<string, string>> = {
	'bark.offboard:send_onchain': 'On-chain send',
};

/** The subsystem of a refresh, the movement operators most often hide */
export const ARK_REFRESH_SUBSYSTEM = 'bark.round';

/**
 * Names a movement for the operator from the subsystem and kind Bark recorded it under.
 * A subsystem this version doesn't know is shown as its own name, so movements from newer wallets still read.
 * @param {string} subsystem - e.g. bark.lightning_receive
 * @param {string} kind - e.g. receive, send_onchain
 * @returns {string} e.g. Lightning receive
 */
export function getArkMovementLabel(subsystem: string, kind: string): string {
	const kind_label = KIND_LABELS[`${subsystem}:${kind}`];
	if (kind_label) return kind_label;
	const subsystem_label = SUBSYSTEM_LABELS[subsystem];
	if (subsystem_label) return subsystem_label;
	const name = subsystem.replace(/^bark\./, '').replace(/_/g, ' ');
	return name ? name.charAt(0).toUpperCase() + name.slice(1) : kind || 'Unknown';
}

/**
 * Reads a sat amount typed by the operator: a positive whole number, or null when it's blank
 * @param {number | string | null | undefined} value - the form value
 * @returns {number | null} the whole sats, or null for blank or invalid input
 */
export function parseArkSats(value: number | string | null | undefined): number | null {
	if (value === null || value === undefined || value === '') return null;
	const amount = Number(value);
	if (!Number.isInteger(amount) || amount <= 0) return null;
	return amount;
}
