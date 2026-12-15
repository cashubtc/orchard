/**
 * A cashu-ts wallet on the host, reaching the stack's mint at the port docker
 * publishes for it. Restores one keyset at a time, so the scan stays as small
 * as that keyset's history.
 */

/* Vendor Dependencies */
import {CheckStateEnum, Mint, Wallet, mnemonicToSeedSync, sumProofs} from '@cashu/cashu-ts';
/* Native Dependencies */
import {cached} from './_cache';
import {dockerExec} from './docker-cli';
import type {ConfigInfo} from '@e2e/types/config';

/** The mint's URL from the host, read from the port docker publishes for it. */
function hostMintUrl(config: ConfigInfo): string {
	return cached(`cashu-ts.mintUrl:${config.name}`, () => {
		const published = dockerExec(['port', config.containers.mint, String(config.mintPort)]).split('\n')[0];
		return `http://127.0.0.1:${published.split(':').pop()}`;
	});
}

/** Restore `words` on one sat keyset at the stack's mint; returns what the mint still counts unspent there. */
export async function cashuRestoreUnspent(config: ConfigInfo, words: string[], keyset_id: string): Promise<number> {
	const wallet = new Wallet(new Mint(hostMintUrl(config)), {unit: 'sat', bip39seed: mnemonicToSeedSync(words.join(' '))});
	await wallet.loadMint();
	const {proofs} = await wallet.batchRestore(undefined, undefined, 0, keyset_id);
	const states = await wallet.checkProofsStates(proofs);
	return sumProofs(proofs.filter((_, i) => states[i].state === CheckStateEnum.UNSPENT)).toNumber();
}
