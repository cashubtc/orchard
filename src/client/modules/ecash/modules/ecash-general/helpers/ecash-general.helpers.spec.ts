/* Vendor Dependencies */
import {DateTime} from 'luxon';
/* Application Dependencies */
import {MintInfo} from '@client/modules/mint/classes/mint-info.class';
/* Native Dependencies */
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashOperation} from '@client/modules/ecash/classes/ecash-operation.class';
import {EcashMintStatus} from '@client/modules/ecash/classes/ecash-mint-status.class';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashSeed} from '@client/modules/ecash/classes/ecash-seed.class';
import {ECASH_METHOD_DISPLAY} from '@client/modules/ecash/modules/ecash-general/constants/ecash-general.constants';
/* Shared Dependencies */
import {OrchardEcashOperation, WalletOperationState, WalletOperationType} from '@shared/generated.types';
/* Local Dependencies */
import {
	buildActivityGroups,
	buildAmountChars,
	buildBalanceCells,
	buildMintFeatures,
	buildUnitChips,
	findEcashOrchardMint,
	getBalanceCellsWidth,
	getEcashAmountText,
	getEcashCountdown,
	getEcashMintBalance,
	getEcashMintUnitChips,
	getEcashPageUnit,
	getEcashReceived,
	getEcashTimeAgo,
	getMintOnlineText,
	getMintRestoreUrls,
	getMintStatusPill,
	getMintSubtitle,
	getTimeOffsetLabel,
	isEcashBackupDue,
	isEcashOperationSettled,
	pickEcashPaySource,
	pickEcashReceiveTarget,
	pickEcashSendSource,
} from './ecash-general.helpers';

describe('send sources', () => {
	const mint = (id: string, urls: string[]): EcashMint => new EcashMint({id, urls, is_orchard: false, created_at: 0, info: null});
	const kelp = mint('kelp', ['https://mint.kelp.example']);
	const cedar = mint('cedar', ['https://mint.cedar.example']);
	const unpublished = mint('orchard', []);
	const balances = [
		new EcashBalance({mint_id: 'kelp', unit: 'sat', balance: 3150}),
		new EcashBalance({mint_id: 'kelp', unit: 'usd', balance: 900000}),
		new EcashBalance({mint_id: 'cedar', unit: 'sat', balance: 12400}),
		new EcashBalance({mint_id: 'cedar', unit: 'eur', balance: 0}),
		new EcashBalance({mint_id: 'orchard', unit: 'sat', balance: 99999}),
	];

	it('lists the units a mint holds ecash in, bitcoin first', () => {
		expect(getEcashMintUnitChips(balances, 'kelp')).toEqual([
			{unit: 'sat', amount: 3150},
			{unit: 'usd', amount: 900000},
		]);
		expect(getEcashMintUnitChips(balances, 'cedar')).toEqual([{unit: 'sat', amount: 12400}]);
	});

	it('starts a send at the mint holding the most in the page unit, else the most in any, passing over mints without a public URL', () => {
		const mints = [kelp, cedar, unpublished];
		expect(pickEcashSendSource(mints, balances, 'sat')).toEqual({mint: cedar, unit: 'sat'});
		expect(pickEcashSendSource(mints, balances, 'usd')).toEqual({mint: kelp, unit: 'usd'});
		expect(pickEcashSendSource(mints, balances, 'eur')).toEqual({mint: kelp, unit: 'usd'});
	});

	it('falls back to a mint without a public URL only when no other mint holds ecash, and to nothing when none does', () => {
		expect(pickEcashSendSource([unpublished, cedar], balances, 'sat')).toEqual({mint: cedar, unit: 'sat'});
		expect(pickEcashSendSource([unpublished], balances, 'sat')).toEqual({mint: unpublished, unit: 'sat'});
		expect(pickEcashSendSource([kelp], [], 'sat')).toBeNull();
	});

	it('starts a payment at the mint holding the most in the page unit that pays out in it, whatever its URLs', () => {
		const melts = (id: string, units: string[]): EcashMint =>
			new EcashMint({
				id,
				urls: [],
				is_orchard: false,
				created_at: 0,
				info: {
					name: id,
					nuts: {
						nut4: {disabled: false, methods: []},
						nut5: {disabled: false, methods: units.map((unit) => ({method: 'bolt11', unit}))},
					},
				},
			});
		const orchard_pays = melts('orchard', ['sat']);
		const kelp_pays = melts('kelp', ['sat']);
		expect(pickEcashPaySource([kelp_pays, orchard_pays], balances, 'sat', ['bolt11'])).toEqual({mint: orchard_pays, unit: 'sat'});
		expect(pickEcashPaySource([kelp_pays], balances, 'usd', ['bolt11'])).toEqual({mint: kelp_pays, unit: 'sat'});
		expect(pickEcashPaySource([kelp_pays], balances, 'sat', ['bolt12'])).toBeNull();
		expect(pickEcashPaySource([kelp, cedar], balances, 'sat', ['bolt11'])).toBeNull();
	});

	it('reads what a mint holds in a unit, or null when it holds none', () => {
		expect(getEcashMintBalance(balances, 'kelp', 'USD')).toBe(900000);
		expect(getEcashMintBalance(balances, 'cedar', 'eur')).toBeNull();
	});
});

describe('pickEcashReceiveTarget', () => {
	const mint = (id: string, units: string[]): EcashMint =>
		new EcashMint({
			id,
			urls: [],
			is_orchard: false,
			created_at: 0,
			info: {
				nuts: {
					nut4: {disabled: false, methods: units.map((unit) => ({method: 'bolt11', unit}))},
					nut5: {disabled: false, methods: []},
				},
			},
		});
	const fern = mint('fern', ['sat']);
	const kelp = mint('kelp', ['usd', 'sat']);
	const cedar = mint('cedar', ['eur']);
	const balances = [
		new EcashBalance({mint_id: 'kelp', unit: 'sat', balance: 3150}),
		new EcashBalance({mint_id: 'cedar', unit: 'sat', balance: 99999}),
	];

	it('lands at the mint holding the most in the page unit among mints taking the method in it, the first on a tie', () => {
		expect(pickEcashReceiveTarget([fern, kelp, cedar], balances, 'SAT', 'bolt11')).toEqual({mint: kelp, unit: 'sat'});
		expect(pickEcashReceiveTarget([fern, kelp], [], 'sat', 'bolt11')).toEqual({mint: fern, unit: 'sat'});
	});

	it('falls back to the first mint taking the method, in its first unit, and to nothing when none takes it', () => {
		expect(pickEcashReceiveTarget([cedar, kelp], balances, 'gbp', 'bolt11')).toEqual({mint: cedar, unit: 'eur'});
		expect(pickEcashReceiveTarget([kelp], balances, null, 'bolt11')).toEqual({mint: kelp, unit: 'sat'});
		expect(pickEcashReceiveTarget([kelp], balances, 'sat', 'bolt12')).toBeNull();
	});
});

describe('getEcashReceived', () => {
	const send = new EcashOperation({
		id: 'op-1',
		mint_id: 'kelp',
		type: WalletOperationType.Send,
		state: WalletOperationState.Reclaimed,
		unit: 'sat',
		amount: 2100,
		reclaimed: 1597,
		claimed: 500,
		created_at: 0,
		updated_at: 0,
	});

	it('lands what a receive brought in, and for a reclaim what came back with the split', () => {
		const received = new EcashOperation({...send, type: WalletOperationType.Receive, state: WalletOperationState.Finalized});
		expect(getEcashReceived(received)).toEqual({amount: 2100, unit: 'sat', reclaim: null});
		expect(getEcashReceived(send)).toEqual({amount: 1597, unit: 'sat', reclaim: {token: 2100, claimed: 500}});
	});
});

describe('getEcashCountdown', () => {
	it('counts minutes and seconds, then hours and minutes from an hour up, never below zero', () => {
		expect(getEcashCountdown(582)).toBe('9m 42s');
		expect(getEcashCountdown(59.9)).toBe('59s');
		expect(getEcashCountdown(3900)).toBe('1h 5m');
		expect(getEcashCountdown(-4)).toBe('0s');
	});
});

describe('getMintSubtitle', () => {
	it('names the host, or a Tor address, then the software', () => {
		expect(getMintSubtitle('https://mint.cedar.example', 'cdk-mintd/0.18.1')).toBe('mint.cedar.example · cdk-mintd 0.18.1');
		expect(getMintSubtitle('http://cedarmintq7v3xabcdefghij.onion', null)).toBe('Tor address');
	});

	it('is null for a mint without a public URL', () => {
		expect(getMintSubtitle(null, 'cdk-mintd/0.18.1')).toBeNull();
	});
});

describe('getEcashTimeAgo', () => {
	it('is null within a minute, even when the server clock runs ahead', () => {
		expect(getEcashTimeAgo(1_000, 1_059)).toBeNull();
		expect(getEcashTimeAgo(1_005, 1_000)).toBeNull();
	});

	it('says how long ago anything older happened', () => {
		expect(getEcashTimeAgo(1_000, 1_300)).toBe('5 minutes ago');
	});
});

describe('isEcashOperationSettled', () => {
	it('settles a finished operation and a token taken back, nothing still running or failed', () => {
		expect(isEcashOperationSettled(WalletOperationState.Finalized)).toBeTrue();
		expect(isEcashOperationSettled(WalletOperationState.Reclaimed)).toBeTrue();
		expect(isEcashOperationSettled(WalletOperationState.Pending)).toBeFalse();
		expect(isEcashOperationSettled(WalletOperationState.Executing)).toBeFalse();
		expect(isEcashOperationSettled(WalletOperationState.Failed)).toBeFalse();
	});
});

describe('getMintRestoreUrls', () => {
	it('takes the first URL of each mint, leaving out a mint without a public URL', () => {
		const mint = (id: string, urls: string[]) => new EcashMint({id, urls, is_orchard: false, created_at: 0, info: null});
		const mints = [
			mint('kelp', ['https://kelp.example', 'http://kelp.onion']),
			mint('orchard', []),
			mint('cedar', ['https://cedar.example']),
		];
		expect(getMintRestoreUrls(mints)).toEqual(['https://kelp.example', 'https://cedar.example']);
	});
});

describe('buildUnitChips', () => {
	it('offers every unit at 0, sums balances across mints, and sorts bitcoin first', () => {
		const balances = [
			new EcashBalance({mint_id: 'a', unit: 'SAT', balance: 100}),
			new EcashBalance({mint_id: 'b', unit: 'sat', balance: 50}),
		];
		expect(buildUnitChips(['usd', 'eur', 'sat'], balances)).toEqual([
			{unit: 'sat', amount: 150},
			{unit: 'usd', amount: 0},
			{unit: 'eur', amount: 0},
		]);
	});

	it('adds units only held, not offered', () => {
		expect(buildUnitChips([], [new EcashBalance({mint_id: 'a', unit: 'usd', balance: 25})])).toEqual([{unit: 'usd', amount: 25}]);
	});
});

describe('getEcashPageUnit', () => {
	const balances = [
		new EcashBalance({mint_id: 'a', unit: 'USD', balance: 25}),
		new EcashBalance({mint_id: 'b', unit: 'sat', balance: 0}),
		new EcashBalance({mint_id: 'c', unit: 'eur', balance: 10}),
	];

	it('keeps the picked unit while the wallet holds it', () => {
		expect(getEcashPageUnit(balances, 'usd')).toBe('usd');
	});

	it('falls back to the first unit held, bitcoin first, when none is picked or the picked one is spent', () => {
		expect(getEcashPageUnit(balances, null)).toBe('usd');
		expect(getEcashPageUnit(balances, 'sat')).toBe('usd');
		expect(getEcashPageUnit([...balances, new EcashBalance({mint_id: 'b', unit: 'sat', balance: 1})], null)).toBe('sat');
	});

	it('shows sat while the wallet holds nothing', () => {
		expect(getEcashPageUnit([], 'usd')).toBe('sat');
	});
});

describe('findEcashOrchardMint', () => {
	it('finds the Orchard mint, or none', () => {
		const kelp = new EcashMint({id: 'kelp', urls: [], is_orchard: false, created_at: 0, info: null});
		const orchard = new EcashMint({id: 'orchard', urls: [], is_orchard: true, created_at: 0, info: null});
		expect(findEcashOrchardMint([kelp, orchard])).toBe(orchard);
		expect(findEcashOrchardMint([kelp])).toBeNull();
	});
});

describe('isEcashBackupDue', () => {
	const held = [new EcashBalance({mint_id: 'a', unit: 'sat', balance: 0}), new EcashBalance({mint_id: 'b', unit: 'usd', balance: 5})];

	it('is due once the wallet holds ecash its words were never written down for', () => {
		expect(isEcashBackupDue(new EcashSeed({created_at: 0, backed_up_at: null}), held)).toBeTrue();
	});

	it('is not due once backed up, while the wallet holds nothing, or without a seed', () => {
		expect(isEcashBackupDue(new EcashSeed({created_at: 0, backed_up_at: 1700000000}), held)).toBeFalse();
		expect(isEcashBackupDue(new EcashSeed({created_at: 0, backed_up_at: null}), [held[0]])).toBeFalse();
		expect(isEcashBackupDue(null, held)).toBeFalse();
	});
});

describe('buildAmountChars', () => {
	const render = (text: string, decimals: number, locale = 'en-US') =>
		buildAmountChars(text, decimals, locale)
			.map(({char, ghost}) => (ghost ? `(${char})` : char))
			.join('');

	it('shows a ghost zero until something is typed', () => {
		expect(render('', 0)).toBe('(0)');
	});

	it('groups whole amounts the way the locale does', () => {
		expect(render('1000000', 0)).toBe('1,000,000');
		expect(render('1000000', 0, 'de-DE')).toBe('1.000.000');
	});

	it('ghosts the fraction digits still to be typed after the decimal point', () => {
		expect(render('5.', 2)).toBe('5.(0)(0)');
		expect(render('5.2', 2)).toBe('5.2(0)');
		expect(render('1234.50', 2, 'de-DE')).toBe('1.234,50');
	});
});

describe('getEcashAmountText', () => {
	it('writes out every fraction digit the unit has, so a resting amount shows no ghosts', () => {
		expect(getEcashAmountText('usd', 110)).toBe('1.10');
		expect(getEcashAmountText('sat', 2100)).toBe('2100');
		expect(getEcashAmountText('btc', 12345)).toBe('0.00012345');
		expect(buildAmountChars(getEcashAmountText('usd', 110), 2, 'en-US').some(({ghost}) => ghost)).toBeFalse();
	});
});

describe('buildBalanceCells', () => {
	it('gives digits in any script a full cell and separators a narrow one', () => {
		const widths = (text: string) => buildBalanceCells(text).map((cell) => cell.width);
		expect(widths('2,100')).toEqual([0.665, 0.24, 0.665, 0.665, 0.665]);
		expect(widths('١٬٢٣')).toEqual([0.665, 0.24, 0.665, 0.665]);
		expect(getBalanceCellsWidth(buildBalanceCells('1.5'))).toBeCloseTo(1.57);
	});
});

describe('buildActivityGroups', () => {
	const now = DateTime.fromISO('2026-10-14T15:00:00', {zone: 'UTC', locale: 'en-US'});
	const operation = (created: string, overrides: Partial<OrchardEcashOperation> = {}) =>
		new EcashOperation({
			id: created,
			mint_id: 'mint-1',
			type: WalletOperationType.Issue,
			state: WalletOperationState.Finalized,
			unit: 'sat',
			amount: 2100,
			created_at: DateTime.fromISO(created, {zone: 'UTC'}).toUnixInteger(),
			updated_at: 0,
			...overrides,
		});

	it('groups the past week by day and older operations by month, timing rows to fit their group', () => {
		const operations = [
			operation('2026-10-14T14:02'),
			operation('2026-10-14T11:20'),
			operation('2026-10-13T18:40'),
			operation('2026-10-12T09:15'),
			operation('2026-10-08T08:00'),
			operation('2026-10-07T08:00'),
			operation('2026-09-28T08:00'),
			operation('2025-12-03T08:00'),
		];
		const groups = buildActivityGroups(operations, null, now);
		expect(groups.map((group) => group.label)).toEqual([
			'today',
			'yesterday',
			'Monday',
			'Thursday',
			'October',
			'September',
			'December 2025',
		]);
		expect(groups[0].rows.map((row) => row.time)).toEqual([
			jasmine.stringMatching(/^2:02\sPM$/),
			jasmine.stringMatching(/^11:20\sAM$/),
		]);
		expect(groups.slice(4).map((group) => group.rows[0].time)).toEqual(['Oct 7', 'Sep 28', 'Dec 3']);
	});

	it('reads each row from its kind, state and payment method, signed by the way the ecash moved', () => {
		const [{rows}] = buildActivityGroups(
			[
				operation('2026-10-14T14:11', {memo: 'Meetup prizes'}),
				operation('2026-10-14T14:10', {state: WalletOperationState.Executing}),
				operation('2026-10-14T14:09', {state: WalletOperationState.Failed, error: 'Mint unreachable', memo: 'Raffle'}),
				operation('2026-10-14T14:08', {type: WalletOperationType.Mint, method: 'bolt12'}),
				operation('2026-10-14T14:07', {type: WalletOperationType.Mint, method: 'branch'}),
				operation('2026-10-14T14:06', {type: WalletOperationType.Send, state: WalletOperationState.Pending, memo: 'Coffee'}),
				operation('2026-10-14T14:05', {type: WalletOperationType.Send}),
				operation('2026-10-14T14:04', {type: WalletOperationType.Send, state: WalletOperationState.Reclaimed, memo: 'Coffee'}),
				operation('2026-10-14T14:03', {type: WalletOperationType.Receive}),
				operation('2026-10-14T14:02', {type: WalletOperationType.Melt, method: 'bolt11', state: WalletOperationState.Pending}),
				operation('2026-10-14T14:01', {
					type: WalletOperationType.Melt,
					method: 'onchain',
					state: WalletOperationState.Failed,
					error: 'Mint error 20006: Invoice already paid.',
				}),
			],
			null,
			now,
		);
		expect(rows.map(({title, subtitle, progress, sign, pill}) => ({title, subtitle, progress, sign, pill}))).toEqual([
			{title: 'Issued', subtitle: 'Meetup prizes', progress: 'done', sign: '+', pill: null},
			{title: 'Issuing', subtitle: null, progress: 'open', sign: '+', pill: 'Pending'},
			{title: 'Issue failed', subtitle: 'Mint unreachable', progress: 'failed', sign: null, pill: null},
			{title: 'Received', subtitle: null, progress: 'done', sign: '+', pill: null},
			{title: 'Received', subtitle: null, progress: 'done', sign: '+', pill: null},
			{title: 'Sent', subtitle: 'Coffee', progress: 'open', sign: '−', pill: 'Unclaimed'},
			{title: 'Sent', subtitle: null, progress: 'done', sign: '−', pill: null},
			{title: 'Reclaimed', subtitle: 'Coffee', progress: 'done', sign: null, pill: null},
			{title: 'Received', subtitle: null, progress: 'done', sign: '+', pill: null},
			{title: 'Paying', subtitle: null, progress: 'open', sign: '−', pill: 'Pending'},
			{title: 'Payment failed', subtitle: 'Mint error 20006: Invoice already paid.', progress: 'failed', sign: null, pill: null},
		]);
		const ecash = ECASH_METHOD_DISPLAY.ecash;
		expect(rows.map((row) => row.method)).toEqual([
			ecash,
			ecash,
			ecash,
			{label: 'BOLT 12', icon: 'double_bolt', svg_icon: true},
			{label: 'BRANCH', icon: 'money_bag', svg_icon: false},
			ecash,
			ecash,
			ecash,
			ecash,
			{label: 'BOLT 11', icon: 'bolt', svg_icon: false},
			{label: 'ONCHAIN', icon: 'deployed_code', svg_icon: false},
		]);
	});

	it('titles a payment by its method: sent to an address, paid over Lightning', () => {
		const melt = (time: string, method: string, state = WalletOperationState.Finalized): EcashOperation =>
			operation(time, {type: WalletOperationType.Melt, method, state});
		const [{rows}] = buildActivityGroups(
			[
				melt('2026-10-14T14:03', 'onchain', WalletOperationState.Pending),
				melt('2026-10-14T14:02', 'onchain'),
				melt('2026-10-14T14:01', 'bolt12'),
			],
			null,
			now,
		);
		expect(rows.map((row) => row.title)).toEqual(['Sending', 'Sent', 'Paid']);
	});

	it('converts bitcoin amounts at the oracle price, except for failed operations', () => {
		const [{rows}] = buildActivityGroups(
			[
				operation('2026-10-14T14:03'),
				operation('2026-10-14T14:02', {unit: 'usd', amount: 500}),
				operation('2026-10-14T14:01', {state: WalletOperationState.Failed}),
			],
			100_000,
			now,
		);
		expect(rows.map((row) => row.amount_oracle)).toEqual([210, null, null]);
	});

	it('shows only what left the wallet for a sent token taken back: nothing when it came back whole, else the part claimed first', () => {
		const reclaimed = {type: WalletOperationType.Send, state: WalletOperationState.Reclaimed};
		const [{rows}] = buildActivityGroups(
			[
				operation('2026-10-14T14:02', {...reclaimed, reclaimed: 2100, claimed: 0}),
				operation('2026-10-14T14:01', {...reclaimed, reclaimed: 1600, claimed: 500}),
			],
			100_000,
			now,
		);
		expect(rows.map(({title, sign, amount, amount_oracle}) => ({title, sign, amount, amount_oracle}))).toEqual([
			{title: 'Reclaimed', sign: null, amount: null, amount_oracle: null},
			{title: 'Partly reclaimed', sign: '−', amount: 500, amount_oracle: 50},
		]);
	});
});

describe('mint info helpers', () => {
	const info = new MintInfo({
		nuts: {
			nut4: {
				disabled: false,
				methods: [
					{method: 'bolt11', unit: 'sat', min_amount: 1, max_amount: 500000},
					{method: 'onchain', unit: 'sat', min_amount: 10000, max_amount: null},
				],
			},
			nut5: {disabled: false, methods: []},
			nut7: {supported: true},
			nut15: {methods: []},
			nut17: {supported: [{method: 'bolt11', unit: 'sat', commands: ['bolt11_mint_quote']}]},
			nut21: {openid_discovery: 'https://auth.example', client_id: 'cashu', protected_endpoints: []},
		},
	});

	it('names every optional NUT as the config page does, offered whenever the mint lists it', () => {
		const features = buildMintFeatures(info.nuts);
		const offered = (nut: string) => features.find((feature) => feature.nut === nut)?.supported;
		expect(features.length).toBe(14);
		expect(features[0]).toEqual({label: 'Token check', nut: 'NUT-07', supported: true});
		expect([offered('NUT-08'), offered('NUT-15'), offered('NUT-17'), offered('NUT-21'), offered('NUT-22')]).toEqual([
			false,
			true,
			true,
			true,
			false,
		]);
	});

	it('keeps a known status while statuses load, checking only a mint with none yet', () => {
		const statuses = [new EcashMintStatus({mint_id: 'cedar', online: true, latency_ms: 84, error: null, checked_at: 0})];
		expect(getMintStatusPill(statuses, 'cedar', true)).toEqual({state: 'active', text: 'Online · 84 ms', error: null});
		expect(getMintStatusPill(statuses, 'kelp', true)).toEqual({state: 'loading', text: 'Checking', error: null});
		expect(getMintStatusPill(statuses, 'kelp', false)).toEqual({state: 'disabled', text: 'Unknown', error: null});
	});

	it('reads an online mint with its round trip when known', () => {
		expect(getMintOnlineText(84)).toBe('Online · 84 ms');
		expect(getMintOnlineText(null)).toBe('Online');
	});

	it("describes the mint's clock only when it is more than a minute ahead or behind", () => {
		expect(getTimeOffsetLabel(null)).toBeNull();
		expect(getTimeOffsetLabel(-45)).toBeNull();
		expect(getTimeOffsetLabel(180)).toBe('3 min ahead of Orchard');
		expect(getTimeOffsetLabel(-7200)).toBe('2 h behind Orchard');
	});
});
