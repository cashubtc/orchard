/* Vendor Dependencies */
import {DateTime} from 'luxon';
/* Application Dependencies */
import {compareUnits, getUnitMeta, toDisplayAmount} from '@client/modules/local/helpers/unit.helpers';
import {getNumberSeparator} from '@client/modules/local/helpers/local.helpers';
import {oracleConvertToUSDCents} from '@client/modules/bitcoin/helpers/oracle.helpers';
import {isNutOffered} from '@client/modules/mint/helpers/mint-nut.helpers';
import {getMintUri} from '@client/modules/mint/helpers/mint-uri.helpers';
import {MINT_NUT_TITLES} from '@client/modules/mint/constants/mint.constants';
import {MintNut} from '@client/modules/mint/types/nut.types';
import {CashuUnitChip} from '@client/modules/cashu/types/cashu.types';
import {getCashuMethodDisplay} from '@client/modules/cashu/helpers/cashu.helpers';
import {CashuMethodDisplay} from '@client/modules/cashu/types/cashu.types';
/* Native Dependencies */
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashMintStatus} from '@client/modules/ecash/classes/ecash-mint-status.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
import {EcashSeed} from '@client/modules/ecash/classes/ecash-seed.class';
import {EcashPayMethod} from '@client/modules/ecash/modules/ecash-general/classes/ecash-pay-method.class';
import {ECASH_METHOD_DISPLAY, ECASH_PAY_TITLES} from '@client/modules/ecash/modules/ecash-general/constants/ecash-general.constants';
import {
	EcashActivityGroup,
	EcashActivityProgress,
	EcashActivityRow,
	EcashAmountChar,
	EcashBalanceCell,
	EcashMintFeature,
	EcashMintStatusPill,
	EcashReceived,
	EcashReceiveTarget,
	EcashSendSource,
} from '@client/modules/ecash/modules/ecash-general/types/ecash-general.types';
/* Shared Dependencies */
import {OrchardNuts, WalletOperationState, WalletOperationType} from '@shared/generated.types';

/** How a kind of operation reads in the activity list; without a method it shows the operation's payment method, and pending_pill names its PENDING state */
type EcashActivityKind = {
	method?: CashuMethodDisplay;
	titles: Record<EcashActivityProgress, string>;
	outgoing: boolean;
	pending_pill?: string;
};

const ACTIVITY_KINDS: Record<WalletOperationType, EcashActivityKind> = {
	[WalletOperationType.Issue]: {
		method: ECASH_METHOD_DISPLAY.ecash,
		titles: {done: 'Issued', open: 'Issuing', failed: 'Issue failed'},
		outgoing: false,
	},
	[WalletOperationType.Mint]: {
		titles: {done: 'Received', open: 'Receiving', failed: 'Receive failed'},
		outgoing: false,
	},
	[WalletOperationType.Receive]: {
		method: ECASH_METHOD_DISPLAY.ecash,
		titles: {done: 'Received', open: 'Receiving', failed: 'Receive failed'},
		outgoing: false,
	},
	[WalletOperationType.Send]: {
		method: ECASH_METHOD_DISPLAY.ecash,
		titles: {done: 'Sent', open: 'Sent', failed: 'Send failed'},
		outgoing: true,
		pending_pill: 'Unclaimed',
	},
	[WalletOperationType.Melt]: {
		titles: ECASH_PAY_TITLES,
		outgoing: true,
	},
};

const MINT_TIME_SYNC_S = 60;
const ECASH_RECENT_S = 60;
const BALANCE_DIGIT_EM = 0.665;
const BALANCE_SEPARATOR_EM = 0.24;

/**
 * A mint's status pill: online with latency or unreachable with the reason, checking while a mint with no status yet is being checked
 * @param {EcashMintStatus[]} statuses - Every wallet mint's last probe
 * @param {string} mint_id - The mint to describe
 * @param {boolean} loading - Whether statuses are loading
 * @returns {EcashMintStatusPill} The pill's state, text and error
 */
export function getMintStatusPill(statuses: EcashMintStatus[], mint_id: string, loading: boolean): EcashMintStatusPill {
	const status = statuses.find((item) => item.mint_id === mint_id);
	if (!status) return loading ? {state: 'loading', text: 'Checking', error: null} : {state: 'disabled', text: 'Unknown', error: null};
	if (status.online) return {state: 'active', text: getMintOnlineText(status.latency_ms), error: null};
	return {state: 'inactive', text: 'Unreachable', error: status.error};
}

/**
 * How an online mint reads, with its round trip when known
 * @param {number | null} latency_ms - The mint's round trip, null when unknown
 * @returns {string} "Online", with the latency when known
 */
export function getMintOnlineText(latency_ms: number | null): string {
	return latency_ms === null ? 'Online' : `Online · ${latency_ms} ms`;
}

/**
 * Where a mint is and what it runs: its host, or "Tor address", then its version
 * @param {string | null} url - The mint's URL, null when it has no public one
 * @param {string | null} version - The software it reports, as name/version
 * @returns {string | null} The subtitle, null without a URL
 */
export function getMintSubtitle(url: string | null, version: string | null): string | null {
	if (!url) return null;
	const uri = getMintUri(url);
	const place = uri.type === 'tor' ? 'Tor address' : uri.label;
	const software = version?.replace('/', ' ');
	return software ? `${place} · ${software}` : place;
}

/**
 * How long ago something happened, as "5 minutes ago"; null within a minute, which callers word as just now
 * @param {number} at - Unix seconds it happened
 * @param {number} now - Unix seconds now
 * @returns {string | null} The relative time
 */
export function getEcashTimeAgo(at: number, now: number): string | null {
	if (now - at < ECASH_RECENT_S) return null;
	return DateTime.fromSeconds(at).toRelative({base: DateTime.fromSeconds(now)});
}

/**
 * Time left as "9m 42s", or "1h 5m" from an hour up
 * @param {number} seconds - Seconds left
 * @returns {string} The time left, never below "0s"
 */
export function getEcashCountdown(seconds: number): string {
	const left = Math.max(0, Math.floor(seconds));
	const hours = Math.floor(left / 3600);
	const minutes = Math.floor((left % 3600) / 60);
	if (hours > 0) return `${hours}h ${minutes}m`;
	return minutes > 0 ? `${minutes}m ${left % 60}s` : `${left % 60}s`;
}

/**
 * What an operation landed in the wallet; a sent token taken back says what it held and what someone claimed first
 * @param {EcashOperation} operation - A settled receive, or a reclaimed send
 * @returns {EcashReceived} The amount and unit, with the reclaim's split
 */
export function getEcashReceived(operation: EcashOperation): EcashReceived {
	if (operation.state !== WalletOperationState.Reclaimed) return {amount: operation.amount, unit: operation.unit, reclaim: null};
	return {amount: operation.reclaimed, unit: operation.unit, reclaim: {token: operation.amount, claimed: operation.claimed ?? 0}};
}

/**
 * Whether an operation has settled: finished, or a sent token taken back
 * @param {WalletOperationState} state - The operation's state
 * @returns {boolean} Settled
 */
export function isEcashOperationSettled(state: WalletOperationState): boolean {
	return state === WalletOperationState.Finalized || state === WalletOperationState.Reclaimed;
}

/**
 * The URL a restoring wallet adds for each wallet mint: its first public one
 * @param {EcashMint[]} mints - The wallet's mints
 * @returns {string[]} One URL per mint, leaving out a mint without a public URL
 */
export function getMintRestoreUrls(mints: EcashMint[]): string[] {
	return mints.map((mint) => mint.urls[0]).filter((url): url is string => !!url);
}

/**
 * The units a mint holds ecash in, with what it holds, bitcoin first
 * @param {EcashBalance[]} balances - Wallet balances per mint and unit
 * @param {string} mint_id - The mint
 * @returns {Required<CashuUnitChip>[]} One chip per unit with a balance
 */
export function getEcashMintUnitChips(balances: EcashBalance[], mint_id: string): Required<CashuUnitChip>[] {
	return buildUnitChips(
		[],
		balances.filter((balance) => balance.mint_id === mint_id && balance.balance > 0),
	);
}

/**
 * What the wallet holds at a mint in a unit
 * @param {EcashBalance[]} balances - Wallet balances per mint and unit
 * @param {string} mint_id - The mint
 * @param {string} unit - The unit
 * @returns {number | null} The balance, or null when the mint holds none of the unit
 */
export function getEcashMintBalance(balances: EcashBalance[], mint_id: string, unit: string): number | null {
	return getEcashMintUnitChips(balances, mint_id).find((chip) => chip.unit === unit.toLowerCase())?.amount ?? null;
}

/**
 * Where a send starts: the mint holding the most in the unit, else the most in any unit, among mints with a public URL, else among the rest
 * @param {EcashMint[]} mints - The wallet's mints
 * @param {EcashBalance[]} balances - Wallet balances per mint and unit
 * @param {string | null} unit - The unit the wallet page shows
 * @returns {EcashSendSource | null} The mint and unit, a mint without a public URL when only such mints hold ecash, or null when none does
 */
export function pickEcashSendSource(mints: EcashMint[], balances: EcashBalance[], unit: string | null): EcashSendSource | null {
	const held = balances.filter((balance) => balance.balance > 0 && mints.some((mint) => mint.id === balance.mint_id));
	const sendable = held.filter((balance) => mints.some((mint) => mint.id === balance.mint_id && mint.host));
	return pickHeaviest(sendable.length > 0 ? sendable : held, mints, unit);
}

/**
 * Where a payment starts: the mint holding the most in the unit, else the most in any unit, among mints paying out in it by one of the methods
 * @param {EcashMint[]} mints - The wallet's mints
 * @param {EcashBalance[]} balances - Wallet balances per mint and unit
 * @param {string | null} unit - The unit the wallet page shows
 * @param {string[]} methods - The methods a payment can be made by
 * @returns {EcashSendSource | null} The mint and unit, or null when no mint that can pay holds ecash
 */
export function pickEcashPaySource(
	mints: EcashMint[],
	balances: EcashBalance[],
	unit: string | null,
	methods: string[],
): EcashSendSource | null {
	const pays = (mint: EcashMint, balance: EcashBalance): boolean =>
		mint.id === balance.mint_id && methods.some((method) => mint.getMeltMethod(method, balance.unit.toLowerCase()) !== null);
	const payable = balances.filter((balance) => balance.balance > 0 && mints.some((mint) => pays(mint, balance)));
	return pickHeaviest(payable, mints, unit);
}

/** The mint and unit holding the most among the balances, in the unit when one does */
function pickHeaviest(pool: EcashBalance[], mints: EcashMint[], unit: string | null): EcashSendSource | null {
	const in_unit = pool.filter((balance) => balance.unit.toLowerCase() === unit?.toLowerCase());
	const [best] = (in_unit.length > 0 ? in_unit : pool).sort((a, b) => b.balance - a.balance);
	const mint = mints.find((item) => item.id === best?.mint_id);
	return best && mint ? {mint, unit: best.unit.toLowerCase()} : null;
}

/**
 * Where a receive by a payment method lands: the mint holding the most in the page unit among mints taking the method in it, else the first mint taking the method, in its first unit
 * @param {EcashMint[]} mints - The wallet's mints
 * @param {EcashBalance[]} balances - Wallet balances per mint and unit
 * @param {string | null} unit - The unit the wallet page shows
 * @param {string} method - The payment method
 * @returns {EcashReceiveTarget | null} The mint and unit, or null when no mint takes the method
 */
export function pickEcashReceiveTarget(
	mints: EcashMint[],
	balances: EcashBalance[],
	unit: string | null,
	method: string,
): EcashReceiveTarget | null {
	const page_unit = unit?.toLowerCase() ?? '';
	const held = (mint: EcashMint): number => getEcashMintBalance(balances, mint.id, page_unit) ?? 0;
	const [best] = mints.filter((mint) => mint.getMintMethod(method, page_unit)).sort((a, b) => held(b) - held(a));
	if (best) return {mint: best, unit: page_unit};
	const mint = mints.find((item) => item.getMintUnits(method).length > 0);
	return mint ? {mint, unit: mint.getMintUnits(method)[0]} : null;
}

/**
 * One chip per unit offered or held, with the balances summed, bitcoin first
 * @param {string[]} units - Units the mints offer
 * @param {EcashBalance[]} balances - Wallet balances per mint and unit
 * @returns {Required<CashuUnitChip>[]} The chips; 0 for units with no balance
 */
export function buildUnitChips(units: string[], balances: EcashBalance[]): Required<CashuUnitChip>[] {
	const totals = new Map<string, number>(units.map((unit) => [unit.toLowerCase(), 0]));
	for (const {unit, balance} of balances) {
		const key = unit.toLowerCase();
		totals.set(key, (totals.get(key) ?? 0) + balance);
	}
	return [...totals].map(([unit, amount]) => ({unit, amount})).sort((a, b) => compareUnits(a.unit, b.unit));
}

/**
 * The unit the wallet page shows: the picked one while the wallet holds it, else the first one held, bitcoin first, else sat
 * @param {EcashBalance[]} balances - Wallet balances per mint and unit
 * @param {string | null} selected - The unit last picked on the page
 * @returns {string} The unit
 */
export function getEcashPageUnit(balances: EcashBalance[], selected: string | null): string {
	const held = buildUnitChips(
		[],
		balances.filter((balance) => balance.balance > 0),
	).map((chip) => chip.unit);
	return held.find((unit) => unit === selected) ?? held[0] ?? 'sat';
}

/**
 * The Orchard mint among the wallet's mints, the only one ecash is issued from
 * @param {EcashMint[]} mints - The wallet's mints
 * @returns {EcashMint | null} The Orchard mint, or null when the wallet has none
 */
export function findEcashOrchardMint(mints: EcashMint[]): EcashMint | null {
	return mints.find((mint) => mint.is_orchard) ?? null;
}

/**
 * Whether the wallet holds ecash its recovery words were never written down for
 * @param {EcashSeed | null} seed - The wallet's seed, null before the wallet's first use or when it failed to load
 * @param {EcashBalance[]} balances - Wallet balances per mint and unit
 * @returns {boolean} A backup is due
 */
export function isEcashBackupDue(seed: EcashSeed | null, balances: EcashBalance[]): boolean {
	return !!seed && !seed.backed_up_at && balances.some((balance) => balance.balance > 0);
}

/**
 * Lays a formatted balance out in fixed-width cells, so its digits don't shift while it counts
 * @param {string} text - The balance in the locale's format
 * @returns {EcashBalanceCell[]} Each character with its cell width in ems
 */
export function buildBalanceCells(text: string): EcashBalanceCell[] {
	return [...text].map((char) => ({char, width: /\p{Nd}/u.test(char) ? BALANCE_DIGIT_EM : BALANCE_SEPARATOR_EM}));
}

/**
 * How wide a balance's cells are together
 * @param {EcashBalanceCell[]} cells - The balance's cells
 * @returns {number} The width in ems
 */
export function getBalanceCellsWidth(cells: EcashBalanceCell[]): number {
	return cells.reduce((width, cell) => width + cell.width, 0);
}

/**
 * Lays a typed amount out character by character in the locale's format
 * @param {string} text - The amount typed so far, with '.' as its decimal point
 * @param {number} decimals - Fraction digits the unit allows
 * @param {string} locale - Locale for digit grouping and the decimal separator
 * @returns {EcashAmountChar[]} The characters, with ghost zeros for an empty amount and untyped fraction digits
 */
export function buildAmountChars(text: string, decimals: number, locale: string): EcashAmountChar[] {
	const [integer, fraction] = text.split('.');
	const typed = (value: string): EcashAmountChar[] => [...value].map((char) => ({char, ghost: false}));
	const ghosts = (count: number): EcashAmountChar[] => Array.from({length: count}, () => ({char: '0', ghost: true}));
	const chars = integer ? typed(Number(integer).toLocaleString(locale)) : ghosts(1);
	if (fraction === undefined || decimals === 0) return chars;
	return [...chars, ...typed(getNumberSeparator(locale, 'decimal')), ...typed(fraction), ...ghosts(decimals - fraction.length)];
}

/**
 * An amount as the hero shows it at rest, with every fraction digit its unit has, so none reads as one still to type
 * @param {string} unit - The unit the amount is in
 * @param {number} amount - The amount in base units
 * @returns {string} The amount in display units, with '.' as its decimal point
 */
export function getEcashAmountText(unit: string, amount: number): string {
	return toDisplayAmount(unit, amount).toFixed(getUnitMeta(unit).decimals);
}

/**
 * Groups operations by day for the past week, then by month, each row timed to fit its group
 * @param {EcashOperation[]} operations - Operations, newest first
 * @param {number | null} oracle_price - Latest bitcoin price in USD, for the conversions under bitcoin amounts
 * @param {DateTime} now - The current time, in the zone and locale to show
 * @returns {EcashActivityGroup[]} The groups, newest first
 */
export function buildActivityGroups(operations: EcashOperation[], oracle_price: number | null, now: DateTime): EcashActivityGroup[] {
	const groups: EcashActivityGroup[] = [];
	const today = now.startOf('day');
	for (const operation of operations) {
		const created = DateTime.fromSeconds(operation.created_at, {zone: now.zone, locale: now.locale ?? undefined});
		const days = Math.round(today.diff(created.startOf('day'), 'days').days);
		const recent = days < 7;
		const key = created.toFormat(recent ? 'yyyy-MM-dd' : 'yyyy-MM');
		const time = recent ? created.toLocaleString(DateTime.TIME_SIMPLE) : created.toLocaleString({month: 'short', day: 'numeric'});
		const row = buildActivityRow(operation, oracle_price, time);
		const group = groups.at(-1);
		if (group?.key === key) group.rows.push(row);
		else groups.push({key, label: getActivityGroupLabel(created, now, days, recent), rows: [row]});
	}
	return groups;
}

/**
 * Names an activity group: relative for today and yesterday, the weekday within a week, the month after that
 * @param {DateTime} created - When the group's first operation was created
 * @param {DateTime} now - The current time
 * @param {number} days - Calendar days between the two
 * @param {boolean} recent - Whether the group is a day within the past week
 * @returns {string} The group label
 */
function getActivityGroupLabel(created: DateTime, now: DateTime, days: number, recent: boolean): string {
	if (days < 2) return created.toRelativeCalendar({base: now, unit: 'days'}) ?? '';
	if (recent) return created.toFormat('cccc');
	return created.toLocaleString(created.year === now.year ? {month: 'long'} : {month: 'long', year: 'numeric'});
}

/**
 * Lays one operation out for its activity row
 * @param {EcashOperation} operation - The operation
 * @param {number | null} oracle_price - Latest bitcoin price in USD
 * @param {string} time - When it happened, as its group shows it
 * @returns {EcashActivityRow} The row
 */
function buildActivityRow(operation: EcashOperation, oracle_price: number | null, time: string): EcashActivityRow {
	const kind = ACTIVITY_KINDS[operation.type];
	const progress = getActivityProgress(operation.state);
	const failed = progress === 'failed';
	const amount = getActivityAmount(operation);
	return {
		operation,
		time,
		title: getActivityTitle(kind, operation, progress),
		subtitle: failed ? operation.error : operation.memo,
		method: kind.method ?? getCashuMethodDisplay(operation.method),
		progress,
		sign: amount === null ? null : getActivitySign(kind, operation.state),
		pill: getActivityPill(kind, operation.state, progress),
		amount,
		amount_oracle: failed || amount === null ? null : oracleConvertToUSDCents(amount, oracle_price, operation.unit),
	};
}

/**
 * A row's title by its kind and progress, a payment's by the method it went by; a sent token taken back says whether someone claimed part of it first
 * @param {EcashActivityKind} kind - The operation's kind
 * @param {EcashOperation} operation - The operation
 * @param {EcashActivityProgress} progress - Where the operation stands
 * @returns {string} The title
 */
function getActivityTitle(kind: EcashActivityKind, operation: EcashOperation, progress: EcashActivityProgress): string {
	if (operation.state === WalletOperationState.Reclaimed) return operation.claimed ? 'Partly reclaimed' : 'Reclaimed';
	const paid_by = operation.type === WalletOperationType.Melt ? EcashPayMethod.find(operation.method) : null;
	return (paid_by?.titles ?? kind.titles)[progress];
}

/**
 * What left or reached the wallet; for a sent token taken back, only the part someone claimed first
 * @param {EcashOperation} operation - The operation
 * @returns {number | null} The amount, none for a token that came back whole
 */
function getActivityAmount(operation: EcashOperation): number | null {
	if (operation.state !== WalletOperationState.Reclaimed) return operation.amount;
	return operation.claimed || null;
}

/**
 * Where an operation stands, from its saga state; a reclaimed token is settled
 * @param {WalletOperationState} state - The operation's state
 * @returns {EcashActivityProgress} Done, open or failed
 */
function getActivityProgress(state: WalletOperationState): EcashActivityProgress {
	if (isEcashOperationSettled(state)) return 'done';
	if (state === WalletOperationState.Failed) return 'failed';
	return 'open';
}

/**
 * The sign before a row's amount, by the way the ecash moved
 * @param {EcashActivityKind} kind - The operation's kind
 * @param {WalletOperationState} state - The operation's state
 * @returns {EcashActivityRow['sign']} + or −, none for a failed operation, as nothing moved
 */
function getActivitySign(kind: EcashActivityKind, state: WalletOperationState): EcashActivityRow['sign'] {
	if (state === WalletOperationState.Failed) return null;
	return kind.outgoing ? '−' : '+';
}

/**
 * The pill an open row carries: its kind's name for PENDING, else Pending
 * @param {EcashActivityKind} kind - The operation's kind
 * @param {WalletOperationState} state - The operation's state
 * @param {EcashActivityProgress} progress - Where the operation stands
 * @returns {string | null} The pill's text, null once it has settled
 */
function getActivityPill(kind: EcashActivityKind, state: WalletOperationState, progress: EcashActivityProgress): string | null {
	if (progress !== 'open') return null;
	if (state === WalletOperationState.Pending && kind.pending_pill) return kind.pending_pill;
	return 'Pending';
}

/**
 * Every optional NUT, named as on the mint's config page, and whether the mint offers it
 * @param {OrchardNuts} nuts - The mint's NUT settings
 * @returns {EcashMintFeature[]} One feature per NUT beyond minting and melting
 */
export function buildMintFeatures(nuts: OrchardNuts): EcashMintFeature[] {
	return (Object.keys(MINT_NUT_TITLES) as MintNut[])
		.filter((nut) => nut !== 'nut4' && nut !== 'nut5')
		.map((nut) => ({label: MINT_NUT_TITLES[nut], nut: `NUT-${nut.slice(3).padStart(2, '0')}`, supported: isNutOffered(nuts[nut])}));
}

/**
 * How far a mint's clock is from Orchard's, only when it is out of sync by more than a minute
 * @param {number | null} offset - Seconds the mint's clock is ahead, negative when behind; null when it sends no time
 * @returns {string | null} The offset in words, or null when in sync or not reported
 */
export function getTimeOffsetLabel(offset: number | null): string | null {
	if (offset === null || Math.abs(offset) <= MINT_TIME_SYNC_S) return null;
	const minutes = Math.round(Math.abs(offset) / 60);
	const amount = minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`;
	return `${amount} ${offset > 0 ? 'ahead of' : 'behind'} Orchard`;
}
