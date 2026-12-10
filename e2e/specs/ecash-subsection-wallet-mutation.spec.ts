/**
 * Mutation spec: the admin's ecash wallet on `/ecash` moving real money —
 * issue, receive and pay over BOLT 11, send and reclaim a token, swap tokens
 * with a second wallet, and back up the seed.
 *
 * Oracles:
 *   - the admin's spendable balance → `orchard.ecashBalance`, asserted as an
 *     exact delta per test (fees from the operation's own `fee`)
 *   - each operation's end state → `orchard.latestWalletOperation`
 *   - the mint side → `mint.quoteIssued`; the paid node → `invoiceSettled`
 *   - a second wallet → cdk-cli in the stack's `<config>-wallet` container
 *
 * Suite-green: one wallet per stack, so the describe runs serially and every
 * test asserts deltas, never totals. Issued ecash stays in the wallet; the
 * backup confirm runs once per wallet and skips after.
 *
 * NOT covered:
 *   - BOLT 12 and onchain receive / onchain pay (methods describe, cln-cdk only)
 *   - adding or removing a second mint, receiving from an unknown mint
 *     (`stack-only` — one mint per stack)
 *   - "Tokens need a public URL", BOLT 12 pay (same melt saga), animated QR,
 *     share, activity grouping (`unit-better`)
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
import {invoiceSettled, newInvoice, payInvoice} from '@e2e/helpers/backend/regtest';
import {cdkCliBalance, cdkCliReceive, cdkCliSend, cdkCliTopUp} from '@e2e/helpers/backend/cdk-cli';
import {matchGql} from '@e2e/helpers/ui/gql-intercept';
import type {ConfigInfo} from '@e2e/types/config';

/** The admin's spendable sats. */
function adminSats(config: ConfigInfo): number {
	return orchard.ecashBalance(config, TEST_ADMIN.name, 'sat');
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

test.describe('ecash wallet money loop — /ecash', {tag: '@ecash-loop'}, () => {
	test.describe.configure({mode: 'serial', timeout: 90_000});

	test.beforeEach(async ({context}, testInfo) => {
		const config = getConfig(testInfo.project.name);
		test.skip(config.ln === false, 'no Lightning to pay or be paid from');
		await context.grantPermissions(['clipboard-read', 'clipboard-write'], {origin: config.orchardUrl});
	});

	test('Issue adds ecash from the mint without a payment', async ({page}, testInfo) => {
		const config = getConfig(testInfo.project.name);
		// cdk's wallet reserves the onchain fee up front, so the methods describe needs headroom
		const sats = config.onchain ? 20_000 : 2_000;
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
		const operation = orchard.latestWalletOperation(config, TEST_ADMIN.name, 'ISSUE');
		expect(operation).toMatchObject({state: 'FINALIZED', amount: sats});
		expect(mint.quoteIssued(config, operation!.quote_id!), 'the mint issued the quote').toBe(true);
	});

	test('Receive by BOLT 11: an invoice paid from another node lands as ecash', async ({page}, testInfo) => {
		const config = getConfig(testInfo.project.name);
		const before = adminSats(config);
		await openWallet(page, 'Receive');
		await page.locator('orc-ecash-subsection-wallet-receive-token').getByRole('button', {name: 'Method: ECASH'}).click();
		await page
			.getByRole('radiogroup', {name: 'Receive with'})
			.getByRole('radio', {name: /^BOLT 11/})
			.click();
		const quote_new = page.locator('orc-ecash-subsection-wallet-mint-quote-new');
		await quote_new.getByRole('textbox', {name: 'Amount'}).fill('500');
		await quote_new.locator('.ecash-mint-quote-new-submit').click();
		const bolt11 = await copyFrom(page, page.locator('orc-ecash-subsection-wallet-mint-quote .ecash-mint-quote-submit'));
		expect(bolt11).toMatch(/^lnbcrt/);

		payInvoice(config, 'alice', bolt11);
		await expect(receivedTitle(page)).toHaveText('Received', {timeout: 30_000});

		await expect.poll(() => adminSats(config)).toBe(before + 500);
		const operation = orchard.latestWalletOperation(config, TEST_ADMIN.name, 'MINT');
		expect(operation).toMatchObject({state: 'FINALIZED', amount: 500});
		expect(mint.quoteIssued(config, operation!.quote_id!), 'the mint issued the quote').toBe(true);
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
		if (cdkCliBalance(config) < 150) cdkCliTopUp(config, 1_000);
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

	test('Backup refuses a wrong password and shows the 12 recovery words', async ({page}, testInfo) => {
		const config = getConfig(testInfo.project.name);
		test.skip(config.name !== CANARY, 'backup runs on the canary only');
		await page.goto('/settings/user');
		await page.getByTestId('settings-subsection-user-ecash-backup').click();
		const backup = page.locator('orc-ecash-general-backup');
		await backup.getByLabel('Password', {exact: true}).fill('not-the-password');
		await backup.getByTestId('ecash-general-backup-submit').click();
		await expect(backup).toContainText('That password doesn’t match your account.');
		await revealWords(page);
	});

	test('Confirming the backup clears the reminder on home and /ecash', async ({page}, testInfo) => {
		const config = getConfig(testInfo.project.name);
		test.skip(config.name !== CANARY, 'backup runs on the canary only');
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
