/**
 * Mutation spec: the admin's ecash wallet on `/ecash` moving real money —
 * issue, receive and pay over BOLT 11, send and reclaim a token, swap tokens
 * with a second wallet, and back up the seed and restore it at the mint; on cln-cdk, also receive over
 * BOLT 12 and onchain, and send onchain; on fake-cdk (no Lightning), Issue
 * refused by the mint, BOLT 11 receive in sat and USD, and home's unit hand-off.
 *
 * Oracles:
 *   - the admin's spendable balance → `orchard.ecashBalance`, asserted as an
 *     exact delta per test (fees from the operation's own `fee`)
 *   - each operation's end state → `orchard.latestWalletOperation`
 *   - the mint side → `mint.quoteIssued`; the paid node → `invoiceSettled`;
 *     the paid address → `receivedByAddress`
 *   - a second wallet → cdk-cli in the stack's `<config>-wallet` container
 *   - the revealed words → a cashu-ts restore of the newest keyset, matched to
 *     `orchard.ecashUnspent`
 *
 * Suite-green: one wallet per stack, so each describe runs serially, the file
 * runs in order on one worker, and every test asserts deltas, never totals.
 * Issued ecash stays in the wallet; the backup confirm runs once per wallet
 * and skips after, so only a recreated canary covers it. Paid offers and addresses are never handed out again, so
 * each run receives on a fresh one.
 *
 * NOT covered:
 *   - BOLT 12 and onchain on other stacks (`stack-only` — only cln-cdk
 *     offers them)
 *   - adding or removing a second mint, receiving from an unknown mint
 *     (`stack-only` — one mint per stack)
 *   - "Tokens need a public URL", BOLT 12 pay (same melt saga), msat receive
 *     (same path, another unit), animated QR, share, activity grouping
 *     (`unit-better`)
 *   - camera scan (`synthetic` — the paste path is covered)
 *   - lost connection, the double-pay guard, melt failure → Try again
 *     (`disruptive`)
 *   - mobile sheets (`viewport`)
 *   - the loop on lnd-cdk, cln-nutshell and pecan (`stack-only` — same mint
 *     implementations as the two loop stacks, or no BOLT 11)
 */

import {test, expect, type Locator, type Page} from '@playwright/test';

import {CANARY, getConfig, TEST_ADMIN} from '@e2e/helpers/config';
import {mint, orchard} from '@e2e/helpers/backend';
import {
	invoiceSettled,
	mine,
	newAddress,
	newInvoice,
	payInvoice,
	payOffer,
	receivedByAddress,
	sendToAddress,
} from '@e2e/helpers/backend/regtest';
import {cdkCliBalance, cdkCliReceive, cdkCliSend, cdkCliTopUp} from '@e2e/helpers/backend/cdk-cli';
import {cashuRestoreUnspent} from '@e2e/helpers/backend/cashu-ts';
import {matchGql} from '@e2e/helpers/ui/gql-intercept';
import {methodLabel} from '@e2e/helpers/ui/payment-method';
import type {ConfigInfo} from '@e2e/types/config';

/** The admin's spendable sats. */
function adminSats(config: ConfigInfo): number {
	return orchard.ecashBalance(config, TEST_ADMIN.name, 'sat');
}

/** The admin's newest `type` operation finalized for `amount`, and the mint issued its quote. */
function expectQuoteIssued(config: ConfigInfo, type: 'ISSUE' | 'MINT', amount: number): void {
	const operation = orchard.latestWalletOperation(config, TEST_ADMIN.name, type);
	expect(operation).toMatchObject({state: 'FINALIZED', amount});
	expect(mint.quoteIssued(config, operation!.quote_id!), 'the mint issued the quote').toBe(true);
}

/** Confirmations the mint waits for onchain, as `/v1/info` publishes them; cdk settles sends at the same depth. */
function onchainConfirmations(config: ConfigInfo): number {
	const method = mint.getInfo(config).nuts?.['4'].methods.find((m) => m.method === 'onchain' && m.unit === 'sat');
	const required = method?.options?.confirmations;
	if (!required) throw new Error(`${config.name}'s mint publishes no onchain confirmations in /v1/info`);
	return required;
}

/** SUCCESS / ERROR toast surface. */
function eventToast(page: Page): Locator {
	return page.locator('orc-event-general-stack orc-event-general-stack-message .event-message-content');
}

/** The done screen's title: Received, Reclaimed, … */
function receivedTitle(page: Page): Locator {
	return page.locator('orc-ecash-subsection-wallet-received .title-l');
}

/** Open `/ecash` once its mints and balances have loaded, then start `action`. */
async function openWallet(page: Page, action: 'Issue' | 'Send' | 'Receive'): Promise<void> {
	await page.goto('/ecash');
	const actions = page.locator('orc-ecash-general-actions');
	await expect(actions.getByRole('button', {name: /^Send/})).toBeEnabled();
	await actions.getByRole('button', {name: new RegExp(`^${action}`)}).click();
}

/** Receive → Method: ECASH → `method` from the Receive with list. */
async function openReceive(page: Page, method: 'bolt11' | 'bolt12' | 'onchain'): Promise<void> {
	await openWallet(page, 'Receive');
	await page.locator('orc-ecash-subsection-wallet-receive-token').getByRole('button', {name: 'Method: ECASH'}).click();
	await page
		.getByRole('radiogroup', {name: 'Receive with'})
		.getByRole('radio', {name: new RegExp(`^${methodLabel(method)}`)})
		.click();
}

/** Receive → BOLT 11 → `amount`, in the unit whose chip reads `unit` → Create invoice. */
async function createMintQuote(page: Page, amount: number, unit?: string): Promise<void> {
	await openReceive(page, 'bolt11');
	const quote_new = page.locator('orc-ecash-subsection-wallet-mint-quote-new');
	if (unit) await quote_new.getByRole('group', {name: 'Unit'}).getByRole('button', {name: unit, exact: true}).click();
	await quote_new.getByRole('textbox', {name: 'Amount'}).fill(String(amount));
	await quote_new.locator('.ecash-mint-quote-new-submit').click();
}

/** Click a Copy button and return what it put on the clipboard. */
async function copyFrom(page: Page, button: Locator): Promise<string> {
	await page.evaluate(() => navigator.clipboard.writeText(''));
	await button.click();
	let copied = '';
	await expect.poll(async () => (copied = await page.evaluate(() => navigator.clipboard.readText()))).not.toBe('');
	return copied;
}

/** Send → ECASH → `sats` → Create token; returns the sent-token screen. */
async function createToken(page: Page, sats: number): Promise<Locator> {
	await openWallet(page, 'Send');
	await page
		.locator('orc-ecash-subsection-wallet-pay-to')
		.getByRole('button', {name: /^Method: /})
		.click();
	await page
		.getByRole('radiogroup', {name: 'Send with'})
		.getByRole('radio', {name: /^ECASH/})
		.click();
	const send = page.locator('orc-ecash-subsection-wallet-send-token');
	await send.getByRole('textbox', {name: 'Amount'}).fill(String(sats));
	await send.locator('.ecash-send-token-submit').click();
	const sent = page.locator('orc-ecash-subsection-wallet-sent-token');
	await expect(sent).toBeVisible();
	return sent;
}

/** Password → Show recovery words; returns the backup panel showing the 12 words. */
async function revealWords(page: Page): Promise<Locator> {
	const backup = page.locator('orc-ecash-general-backup');
	await backup.getByLabel('Password', {exact: true}).fill(TEST_ADMIN.password);
	await backup.getByTestId('ecash-general-backup-submit').click();
	await expect(backup.getByTestId('ecash-general-backup-words').locator('li')).toHaveCount(12);
	return backup;
}

test.beforeEach(async ({context}, testInfo) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write'], {origin: getConfig(testInfo.project.name).orchardUrl});
});

test.describe('ecash wallet money loop — /ecash', {tag: '@ecash-loop'}, () => {
	test.describe.configure({mode: 'serial', timeout: 90_000});

	test.beforeEach(async ({}, testInfo) => {
		test.skip(getConfig(testInfo.project.name).ln === false, 'no Lightning to pay or be paid from');
	});

	test('Issue adds ecash from the mint without a payment', async ({page}, testInfo) => {
		const config = getConfig(testInfo.project.name);
		const sats = 2_000;
		const before = adminSats(config);
		await openWallet(page, 'Issue');
		const issue = page.locator('orc-ecash-subsection-wallet-issue');
		await issue.getByRole('textbox', {name: 'Amount'}).fill(String(sats));
		await issue.locator('.ecash-issue-submit').click();
		await expect(eventToast(page), 'an "override is disabled" refusal needs `cdk-mintd config apply` on this stack').toContainText(
			'Ecash issued!',
			{timeout: 15_000},
		);
		await expect(issue).toHaveCount(0);

		await expect.poll(() => adminSats(config)).toBe(before + sats);
		expectQuoteIssued(config, 'ISSUE', sats);
	});

	test('Receive by BOLT 11: an invoice paid from another node lands as ecash', async ({page}, testInfo) => {
		const config = getConfig(testInfo.project.name);
		const before = adminSats(config);
		await createMintQuote(page, 500);
		const bolt11 = await copyFrom(page, page.locator('orc-ecash-subsection-wallet-mint-quote .ecash-mint-quote-submit'));
		expect(bolt11).toMatch(/^lnbcrt/);

		payInvoice(config, 'alice', bolt11);
		await expect(receivedTitle(page)).toHaveText('Received', {timeout: 30_000});

		await expect.poll(() => adminSats(config)).toBe(before + 500);
		expectQuoteIssued(config, 'MINT', 500);
	});

	test('Send pays a BOLT 11 invoice; the balance drops by the amount plus the fee', async ({page}, testInfo) => {
		const config = getConfig(testInfo.project.name);
		const bolt11 = newInvoice(config, 'far', 200, 'e2e wallet pay');
		const before = adminSats(config);
		await openWallet(page, 'Send');
		const pay_to = page.locator('orc-ecash-subsection-wallet-pay-to');
		await pay_to.locator('textarea.ecash-payment-input-text').fill(bolt11);
		await pay_to.locator('.ecash-pay-to-submit').click();
		const review = page.locator('orc-ecash-subsection-wallet-pay-review');
		await review.locator('.ecash-pay-review-submit').click();
		await expect(review.locator('.ecash-pay-review-status')).toContainText('Paid', {timeout: 60_000});

		await expect.poll(() => invoiceSettled(config, 'far', bolt11), 'the far node was paid').toBe(true);
		const operation = orchard.latestWalletOperation(config, TEST_ADMIN.name, 'MELT');
		expect(operation).toMatchObject({state: 'FINALIZED', amount: 200});
		await expect.poll(() => adminSats(config)).toBe(before - 200 - (operation!.fee ?? 0));
	});

	test('A sent token can be reclaimed before anyone claims it', async ({page}, testInfo) => {
		const config = getConfig(testInfo.project.name);
		const before = adminSats(config);
		const sent = await createToken(page, 100);
		await sent.getByTestId('ecash-subsection-wallet-sent-token-reclaim').click();
		await expect(receivedTitle(page)).toHaveText('Reclaimed');

		const operation = orchard.latestWalletOperation(config, TEST_ADMIN.name, 'SEND');
		expect(operation).toMatchObject({state: 'RECLAIMED', amount: 100});
		// The send's fee carries the redeem fee its reclaim spends, so only it is lost
		await expect.poll(() => adminSats(config)).toBe(before - (operation!.fee ?? 0));
	});

	test('A sent token claimed by another wallet shows Claimed', async ({page}, testInfo) => {
		const config = getConfig(testInfo.project.name);
		test.skip(!config.mintUrl, "tokens carry a mint URL this stack's cdk-cli can't reach");
		const sent = await createToken(page, 300);
		const token = await copyFrom(page, sent.locator('.ecash-sent-token-submit'));
		expect(token).toMatch(/^cashu/);

		cdkCliReceive(config, token);
		await expect(sent.locator('.ecash-sent-token-status')).toContainText('Claimed', {timeout: 45_000});
		expect(orchard.latestWalletOperation(config, TEST_ADMIN.name, 'SEND')).toMatchObject({state: 'FINALIZED', amount: 300});
	});

	test('Receive takes a token from another wallet at a known mint', async ({page}, testInfo) => {
		const config = getConfig(testInfo.project.name);
		// Room for the send's input fee
		if (cdkCliBalance(config) < 200) cdkCliTopUp(config, 1_000);
		const token = cdkCliSend(config, 150);
		const before = adminSats(config);
		await openWallet(page, 'Receive');
		const receive = page.locator('orc-ecash-subsection-wallet-receive-token');
		await receive.getByRole('textbox', {name: 'Ecash token'}).fill(token);
		await expect(receive.locator('orc-ecash-subsection-wallet-fact').filter({hasText: 'From'})).toContainText('Known mint');
		// The review step's button carries the amount after the fee; the paste step's has none
		await receive.locator('.ecash-receive-token-submit', {hasText: /\d/}).click();
		await expect(receivedTitle(page)).toHaveText('Received', {timeout: 30_000});

		const operation = orchard.latestWalletOperation(config, TEST_ADMIN.name, 'RECEIVE');
		expect(operation?.state).toBe('FINALIZED');
		await expect.poll(() => adminSats(config)).toBe(before + 150 - (operation!.fee ?? 0));
	});

	test('Backup refuses a wrong password, shows the mint URL, and its 12 words restore the newest keyset', async ({page}, testInfo) => {
		const config = getConfig(testInfo.project.name);
		await page.goto('/settings/user');
		await page.getByTestId('settings-subsection-user-ecash-backup').click();
		const backup = page.locator('orc-ecash-general-backup');
		await backup.getByLabel('Password', {exact: true}).fill('not-the-password');
		await backup.getByTestId('ecash-general-backup-submit').click();
		await expect(backup).toContainText('That password doesn’t match your account.');
		await revealWords(page);

		const restore_urls = backup.locator('orc-ecash-general-restore-urls');
		await expect(restore_urls.getByTestId('ecash-general-restore-urls-count')).toHaveText('1 mint URL');
		const url = await copyFrom(page, restore_urls.getByRole('button', {name: 'Copy'}));
		expect(url, 'the URL tokens carry').toBe(mint.getInfo(config).urls?.[0]);
		// The words stay in the test: never logged or attached
		const words = await backup.getByTestId('ecash-general-backup-words').locator('li > span:last-child').allTextContents();
		const keyset_id = orchard.ecashNewestKeyset(config, TEST_ADMIN.name, 'sat');
		const unspent = orchard.ecashUnspent(config, TEST_ADMIN.name, keyset_id);
		expect(unspent, 'the newest keyset holds ecash to restore').toBeGreaterThan(0);
		expect(await cashuRestoreUnspent(config, words, keyset_id), 'what the mint still counts unspent there').toBe(unspent);
	});

	test('Confirming the backup clears the reminder on home and /ecash', async ({page}, testInfo) => {
		const config = getConfig(testInfo.project.name);
		test.skip(config.name !== CANARY, 'confirming runs on the canary only');
		test.skip(
			orchard.walletSeedBackedUp(config, TEST_ADMIN.name),
			'the admin wallet is already backed up; confirming runs once per wallet',
		);
		await page.goto('/');
		await page.getByTestId('ecash-general-balance-backup').click();
		await expect(page).toHaveURL(/\/ecash$/);
		const backup = await revealWords(page);
		await backup.getByRole('checkbox', {name: 'I’ve written these words down'}).check();
		await backup.getByTestId('ecash-general-backup-submit').click();
		await expect(backup).toContainText('Wallet backed up');
		await backup.getByTestId('ecash-general-backup-submit').click();
		await expect(backup).toHaveCount(0);

		expect(orchard.walletSeedBackedUp(config, TEST_ADMIN.name), 'the seed is marked backed up').toBe(true);
		await expect(page.getByTestId('ecash-general-balance-backup')).toHaveCount(0);
		// The chip waits on the seed query too; let it land before asserting it stayed away
		const seed = page.waitForResponse(matchGql('ecash_seed'));
		await page.goto('/');
		await seed;
		await expect(page.locator('orc-ecash-general-actions').getByRole('button', {name: /^Send/})).toBeEnabled();
		await expect(page.getByTestId('ecash-general-balance-backup')).toHaveCount(0);
	});
});

test.describe('ecash wallet methods — /ecash', () => {
	test.describe.configure({mode: 'serial'});

	test('Receive by BOLT 12: a new any-amount offer takes a payment', {tag: '@bolt12'}, async ({page}, testInfo) => {
		test.setTimeout(60_000);
		const config = getConfig(testInfo.project.name);
		const before = adminSats(config);
		await openReceive(page, 'bolt12');
		const quote = page.locator('orc-ecash-subsection-wallet-mint-quote');
		await quote.getByRole('button', {name: 'New offer'}).click();
		const offer_new = page.locator('orc-ecash-subsection-wallet-offer-new');
		await expect(offer_new.getByRole('radio', {name: /^Any amount/})).toBeChecked();
		const created = page.waitForResponse(matchGql('ecash_mint_quote_new'));
		await offer_new.locator('.ecash-offer-new-submit').click();
		const {data} = (await (await created).json()) as {data: {ecash_mint_quote_new: {request: string}}};
		await expect(offer_new).toHaveCount(0);
		const total = quote.locator('orc-ecash-subsection-wallet-fact').filter({hasText: 'Total received'});
		await expect(total).toContainText('Nothing yet');
		const offer = await copyFrom(page, quote.locator('.ecash-mint-quote-submit'));
		expect(offer, 'the new offer, not the one the screen opened on').toBe(data.ecash_mint_quote_new.request);

		payOffer(config, 'alice', offer, 400);
		await expect(total).toContainText('1 payment', {timeout: 30_000});

		await expect.poll(() => adminSats(config)).toBe(before + 400);
		expectQuoteIssued(config, 'MINT', 400);
	});

	test('Receive onchain: a deposit shows its confirmations, then lands as ecash', {tag: '@onchain'}, async ({page}, testInfo) => {
		test.setTimeout(120_000);
		const config = getConfig(testInfo.project.name);
		const required = onchainConfirmations(config);
		const before = adminSats(config);
		await openReceive(page, 'onchain');
		const quote = page.locator('orc-ecash-subsection-wallet-mint-quote');
		const status = quote.locator('orc-ecash-subsection-wallet-fact').filter({hasText: 'Status'});
		await expect(status, 'a paid address is never handed out again').toContainText('Waiting for deposit');
		const address = await copyFrom(page, quote.locator('.ecash-mint-quote-submit'));
		expect(address).toMatch(/^bcrt1/);

		sendToAddress(config, address, 5_000);
		mine(config, 1);
		// Orchard counts against the mint's published depth until the mint credits it
		await expect(status).toContainText(`of ${required} confirmations`, {timeout: 60_000});
		mine(config, required);
		await expect(status).toContainText('Received', {timeout: 90_000});

		await expect.poll(() => adminSats(config)).toBe(before + 5_000);
		expectQuoteIssued(config, 'MINT', 5_000);
	});

	test('Send onchain pays a Bitcoin address and settles after confirmations', {tag: '@onchain'}, async ({page}, testInfo) => {
		test.setTimeout(150_000);
		const config = getConfig(testInfo.project.name);
		const address = newAddress(config);
		const before = adminSats(config);
		await openWallet(page, 'Send');
		const pay_to = page.locator('orc-ecash-subsection-wallet-pay-to');
		await pay_to.locator('textarea.ecash-payment-input-text').fill(address);
		await pay_to.getByRole('textbox', {name: 'Amount'}).fill('2000');
		await pay_to.locator('.ecash-pay-to-submit').click();
		const review = page.locator('orc-ecash-subsection-wallet-pay-review');
		const submit = review.locator('.ecash-pay-review-submit');
		await expect(submit).toContainText('Send');
		await submit.click();
		await expect(review.locator('.ecash-pay-review-status')).toContainText('Sent ·', {timeout: 60_000});

		await expect.poll(() => receivedByAddress(config, address, 0), 'the transaction is broadcast').toBe(2_000);
		mine(config, onchainConfirmations(config));
		await expect(review.locator('.ecash-pay-review-icon'), 'the paid check').toBeVisible({timeout: 90_000});

		const operation = orchard.latestWalletOperation(config, TEST_ADMIN.name, 'MELT');
		expect(operation).toMatchObject({state: 'FINALIZED', amount: 2_000});
		await expect.poll(() => adminSats(config)).toBe(before - 2_000 - (operation!.fee ?? 0));
	});
});

test.describe('ecash wallet without Lightning — /ecash', {tag: '@ecash-loop'}, () => {
	test.describe.configure({mode: 'serial'});

	test.beforeEach(async ({}, testInfo) => {
		test.skip(getConfig(testInfo.project.name).ln !== false, 'needs the fake Lightning backend, which pays invoices itself');
	});

	test('The mint refuses Issue while its payment override is off', async ({page}, testInfo) => {
		const config = getConfig(testInfo.project.name);
		const before = adminSats(config);
		await openWallet(page, 'Issue');
		const issue = page.locator('orc-ecash-subsection-wallet-issue');
		await issue.getByRole('textbox', {name: 'Amount'}).fill('100');
		await issue.locator('.ecash-issue-submit').click();
		// fake's mintd.toml leaves `allow_mint_quote_payment_override` off
		await expect(eventToast(page)).toContainText('Mint quote state override is disabled');
		await expect(issue).toBeVisible();

		expect(orchard.latestWalletOperation(config, TEST_ADMIN.name, 'ISSUE')).toMatchObject({state: 'FAILED', amount: 100});
		expect(adminSats(config)).toBe(before);
	});

	test('Receive 100 sat by BOLT 11; the fake backend pays it', async ({page}, testInfo) => {
		const config = getConfig(testInfo.project.name);
		const before = adminSats(config);
		await createMintQuote(page, 100);
		await expect(receivedTitle(page)).toHaveText('Received', {timeout: 10_000});

		await expect.poll(() => adminSats(config)).toBe(before + 100);
		expectQuoteIssued(config, 'MINT', 100);
	});

	test('Receive $1.00 by BOLT 11 in USD', async ({page}, testInfo) => {
		const config = getConfig(testInfo.project.name);
		const usd = (): number => orchard.ecashBalance(config, TEST_ADMIN.name, 'usd');
		const before = usd();
		await createMintQuote(page, 1, 'USD');
		await expect(receivedTitle(page)).toHaveText('Received', {timeout: 10_000});

		await expect.poll(usd, '$1.00 is 100 cents').toBe(before + 100);
		expectQuoteIssued(config, 'MINT', 100);
	});

	test("Home's Send opens the wallet in the unit picked on home", async ({page}, testInfo) => {
		test.skip(orchard.ecashBalance(getConfig(testInfo.project.name), TEST_ADMIN.name, 'usd') === 0, 'needs the USD receive above');
		await page.goto('/');
		const ecash = page.locator('orc-index-subsection-dashboard-ecash-enabled');
		// fake shows fiat as a code, so the balance chip reads "1,00 USD"
		await ecash.getByRole('group', {name: 'Unit'}).getByRole('button', {name: /USD/}).click();
		await ecash.getByRole('button', {name: /^Send/}).click();
		await expect(page).toHaveURL(/\/ecash$/);
		const units = page.locator('orc-ecash-subsection-wallet-pay-to').getByRole('group', {name: 'Unit'});
		await expect(units.getByRole('button', {name: 'USD', exact: true})).toHaveAttribute('aria-pressed', 'true');
	});
});
