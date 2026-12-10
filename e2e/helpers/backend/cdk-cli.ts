/**
 * cdk-cli in the stack's `<config>-wallet` container: a second Cashu wallet on
 * the same mint, reached at the container's `MINT_URL`. Every call runs under
 * `timeout -k 1` inside the container — cdk-cli's `mint` lingers on its NUT-17
 * websocket and ignores SIGTERM, and signals don't cross `docker exec`.
 */

/* Core Dependencies */
import {spawnSync} from 'child_process';
import {randomUUID} from 'crypto';
/* Native Dependencies */
import {cached} from './_cache';
import {dockerExec} from './docker-cli';
import {payInvoice} from './regtest';
import type {ConfigInfo} from '@e2e/types/config';

/** Run cdk-cli for at most `seconds`; returns its exit status and combined output. */
function cdkCli(config: ConfigInfo, seconds: number, args: string[]): {status: number | null; output: string} {
	const res = spawnSync('docker', ['exec', `${config.name}-wallet`, 'timeout', '-k', '1', String(seconds), 'cdk-cli', ...args], {
		encoding: 'utf8',
	});
	return {status: res.status, output: `${res.stdout ?? ''}${res.stderr ?? ''}`};
}

/** The mint URL the wallet container is configured with. */
function walletMintUrl(config: ConfigInfo): string {
	return cached(`cdk-cli.mintUrl:${config.name}`, () => dockerExec(['exec', `${config.name}-wallet`, 'printenv', 'MINT_URL']));
}

/** The cdk-cli wallet's sat balance at its mint; `work_dir` picks a wallet other than the container's own. */
export function cdkCliBalance(config: ConfigInfo, work_dir?: string): number {
	const url = walletMintUrl(config);
	const {status, output} = cdkCli(config, 15, work_dir ? ['-w', work_dir, 'balance'] : ['balance']);
	if (status !== 0) throw new Error(`cdk-cli balance failed (exit ${status}):\n${output}`);
	for (const line of output.split('\n')) {
		const match = /^\d+: (\S+) (\d+) sat$/.exec(line.trim());
		if (match?.[1] === url) return parseInt(match[2], 10);
	}
	return 0;
}

/** Create a `sats` token from the cdk-cli wallet; returns the token. */
export function cdkCliSend(config: ConfigInfo, sats: number): string {
	const {output} = cdkCli(config, 30, ['send', '--mint-url', walletMintUrl(config), '-a', String(sats)]);
	const token = /cashu[AB][A-Za-z0-9+/_=-]+/.exec(output)?.[0];
	if (!token) throw new Error(`cdk-cli send ${sats} returned no token:\n${output}`);
	return token;
}

/** Redeem `token` into the cdk-cli wallet. */
export function cdkCliReceive(config: ConfigInfo, token: string): void {
	const {status, output} = cdkCli(config, 30, ['receive', token]);
	if (status !== 0) throw new Error(`cdk-cli receive failed (exit ${status}):\n${output}`);
}

/** Restore a fresh cdk-cli wallet from `words` at the container's mint; returns its sat balance. The words go in on stdin, and the scratch wallet is removed after. */
export function cdkCliRestore(config: ConfigInfo, words: string[]): number {
	const container = `${config.name}-wallet`;
	const work_dir = `/tmp/orchard-restore-${randomUUID()}`;
	const seeded = spawnSync('docker', ['exec', '-i', container, 'sh', '-c', `mkdir -p ${work_dir} && cat > ${work_dir}/seed`], {
		input: words.join(' '),
		encoding: 'utf8',
	});
	if (seeded.status !== 0) throw new Error(`cdk-cli seed write failed (exit ${seeded.status}):\n${seeded.stderr}`);
	try {
		const {status, output} = cdkCli(config, 120, ['-w', work_dir, 'restore', walletMintUrl(config)]);
		if (status !== 0) throw new Error(`cdk-cli restore failed (exit ${status}):\n${output}`);
		return cdkCliBalance(config, work_dir);
	} finally {
		spawnSync('docker', ['exec', container, 'rm', '-rf', work_dir]);
	}
}

/** Fund the cdk-cli wallet with `sats`: quote a bolt11, alice pays it, redeem by quote id. */
export function cdkCliTopUp(config: ConfigInfo, sats: number): void {
	const url = walletMintUrl(config);
	const before = cdkCliBalance(config);
	const quoted = cdkCli(config, 5, ['mint', url, String(sats), '--wait-duration=0']).output;
	const bolt11 = /lnbcrt[0-9a-z]+/.exec(quoted)?.[0];
	const quote_id = /id=([A-Za-z0-9_-]+)/.exec(quoted)?.[1];
	if (!bolt11 || !quote_id) throw new Error(`cdk-cli mint ${sats} returned no invoice or quote id:\n${quoted}`);
	payInvoice(config, 'alice', bolt11);
	const redeemed = cdkCli(config, 15, ['mint', url, '--quote-id', quote_id, '--wait-duration=0']).output;
	if (cdkCliBalance(config) < before + sats) throw new Error(`cdk-cli top-up of ${sats} didn't land:\n${redeemed}`);
}
