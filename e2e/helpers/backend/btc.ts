/**
 * Bitcoin source-of-truth reads via `bitcoin-cli` in the stack's bitcoind
 * container. Reads that move with each mined block are fresh every call;
 * only a block by hash and the node's network info are cached per worker.
 */

/* Native Dependencies */
import {btcCli, btcCliJson} from './docker-cli';
import {cached} from './_cache';
import {containerBitcoind} from '@e2e/helpers/config';
import type {ConfigInfo} from '@e2e/types/config';

export const btc = {
	blockCount(config: ConfigInfo): number {
		return btcCliJson<number>(containerBitcoind(config), ['getblockcount']);
	},

	getBlockchainInfo(config: ConfigInfo): Record<string, unknown> {
		return btcCliJson(containerBitcoind(config), ['getblockchaininfo']);
	},

	getNetworkInfo(config: ConfigInfo): Record<string, unknown> {
		return cached(`btc.getNetworkInfo:${config.name}`, () => btcCliJson(containerBitcoind(config), ['getnetworkinfo']));
	},

	/** Mempool summary — `bytes` is the total vsize Orchard's `bitcoin_mempool_info` reports. */
	getMempoolInfo(config: ConfigInfo): {bytes: number} {
		return btcCliJson<{bytes: number}>(containerBitcoind(config), ['getmempoolinfo']);
	},

	getBestBlockHash(config: ConfigInfo): string {
		// Raw output: bitcoin-cli returns the hash as a bare hex string, not JSON.
		return btcCli(containerBitcoind(config), ['getbestblockhash']);
	},

	/** Verbosity 2 — matches what Orchard's resolver uses. */
	getBlock(config: ConfigInfo, hash: string): Record<string, unknown> {
		return cached(`btc.getBlock:${config.name}:${hash}`, () => btcCliJson(containerBitcoind(config), ['getblock', hash, '2']));
	},
};
