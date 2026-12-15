/**
 * Feature spec: `orc-ecash-subsection-wallet` — the routed body of
 * `/ecash`, under the section's secondary nav. Shows the wallet balance:
 * one row per unit, or a unitless 0 when the wallet is empty. No
 * `enabledGuard`, so the route mounts on every stack including the
 * backend-less fake-cdk-postgres.
 *
 * Coverage:
 *   - the balance card renders (rows or the empty 0) and the route title lands
 *   - Receive lists ECASH plus each built-in method the mint's NUT-04
 *     advertises (oracle: the daemon's live `/v1/info`)
 *   - tagged @all: proves the section mounts with and without
 *     bitcoin/LN/mint backends wired
 *
 * NOT covered:
 *   - Send's method list (`unit-better` — it depends on the balance, which
 *     the money loop moves)
 */

import {test, expect} from '@playwright/test';

import {getConfig} from '@e2e/helpers/config';
import {mint} from '@e2e/helpers/backend';
import {methodLabel} from '@e2e/helpers/ui/payment-method';

/** Built-in receive methods, in picker order */
const BUILT_IN_METHODS = ['bolt11', 'bolt12', 'onchain'];

test.describe('ecash subsection wallet — /ecash', {tag: '@all'}, () => {
	test.beforeEach(async ({page}) => {
		await page.goto('/ecash');
	});

	test('renders the wallet balance', async ({page}) => {
		const balance = page.locator('orc-ecash-subsection-wallet orc-ecash-general-balance');
		await expect(balance.getByText('Balance', {exact: true})).toBeVisible();
		await expect(balance.locator('orc-graphic-asset, .ecash-balance-empty').first()).toBeVisible();
	});

	test('sets the route title', async ({page}) => {
		await expect(page).toHaveTitle('Orchard | Ecash');
	});

	test('Receive offers ecash plus each built-in method the mint advertises', async ({page}, testInfo) => {
		const nut4 = mint.getInfo(getConfig(testInfo.project.name)).nuts?.['4'];
		const advertised = nut4 && !nut4.disabled ? nut4.methods.map((m) => m.method) : [];
		const expected = ['ECASH', ...BUILT_IN_METHODS.filter((m) => advertised.includes(m)).map(methodLabel)];
		const actions = page.locator('orc-ecash-general-actions');
		// Send unlocks once mints and balances load; Receive opened earlier lists ECASH alone
		await expect(actions.getByRole('button', {name: /Send/})).toBeEnabled();
		await actions.getByRole('button', {name: /Receive/}).click();
		await page.locator('orc-ecash-subsection-wallet-send-receive').getByRole('button', {name: 'Method: ECASH'}).click();
		const methods = page.getByRole('radiogroup', {name: 'Receive with'}).getByRole('radio');
		await expect(methods).toHaveText(expected.map((label) => new RegExp(label)));
	});
});
