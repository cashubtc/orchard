/* Core Dependencies */
import {expect} from '@jest/globals';
/* Vendor Dependencies */
import {Mint, Wallet, getEncodedToken, serializeSwapPreview, type Proof} from '@cashu/cashu-ts';
/* Application Dependencies */
import {createFakeMint, fakeMintRequest} from '#server/test/cashu-fake-mint';
/* Native Dependencies */
import {WalletOperationState, WalletOperationType} from '#server/modules/cashu/wallet/cashuwallet.enums';
import type {CashuWalletOperation} from '#server/modules/cashu/wallet/saga/cashuwalletoperation.entity';
/* Local Dependencies */
import {toWalletOperationUpdate} from './cashuwalletoperation.helpers.js';

describe('toWalletOperationUpdate', () => {
	let wallet: Wallet;
	let proofs: Proof[];

	beforeAll(async () => {
		const mint = createFakeMint({input_fee_ppk: 1000});
		wallet = new Wallet(new Mint('https://mint.example', {customRequest: fakeMintRequest(mint)}), {unit: 'sat'});
		await wallet.loadMint();
		const quote = await wallet.createMintQuoteBolt11(100);
		mint.mint_quotes.get(quote.quote)!.state = 'PAID';
		proofs = await wallet.mintProofsBolt11(100, quote.quote, undefined, {type: 'random', denominations: [64, 32, 4]});
	});

	/** A send of every proof, reclaimed by swapping back the ones given */
	async function reclaimed(taken: Proof[]): Promise<CashuWalletOperation> {
		const swap = await wallet.ops.receive(taken).prepare();
		return {
			id: 'op-1',
			type: WalletOperationType.SEND,
			state: WalletOperationState.RECLAIMED,
			token: getEncodedToken({mint: 'https://mint.example', proofs, unit: 'sat'}),
			preview: JSON.stringify(serializeSwapPreview(swap)),
			inputs: null,
		} as unknown as CashuWalletOperation;
	}

	it('says what a reclaim took back, net of its fee, leaving out the ecash', async () => {
		const update = toWalletOperationUpdate(await reclaimed(proofs));
		expect(update).toEqual({
			id: 'op-1',
			type: WalletOperationType.SEND,
			state: WalletOperationState.RECLAIMED,
			reclaimed: 97,
			claimed: 0,
		});
	});

	it('says what of the token was claimed before a reclaim took the rest', async () => {
		const update = toWalletOperationUpdate(await reclaimed(proofs.filter((proof) => proof.amount.toNumber() !== 32)));
		expect([update.reclaimed, update.claimed]).toEqual([66, 32]);
	});

	it('says nothing came back for a send that was not reclaimed', async () => {
		const update = toWalletOperationUpdate({...(await reclaimed(proofs)), state: WalletOperationState.PENDING});
		expect([update.reclaimed, update.claimed]).toEqual([null, null]);
	});

	it('leaves the amounts empty for a reclaim whose stored swap cannot be read', async () => {
		const update = toWalletOperationUpdate({...(await reclaimed(proofs)), preview: '{"amount":'});
		expect([update.reclaimed, update.claimed]).toEqual([null, null]);
	});
});
