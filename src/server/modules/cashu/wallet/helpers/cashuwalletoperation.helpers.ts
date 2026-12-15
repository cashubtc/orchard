/* Vendor Dependencies */
import {Amount, deserializeProofs, getTokenMetadata, sumProofs, type SerializedSwapPreview} from '@cashu/cashu-ts';
/* Native Dependencies */
import {WalletOperationState} from '#server/modules/cashu/wallet/cashuwallet.enums';
import type {CashuWalletOperation} from '#server/modules/cashu/wallet/saga/cashuwalletoperation.entity';
import type {CashuWalletOperationUpdate} from '#server/modules/cashu/wallet/cashuwallet.types';

/** An operation as the API shows it: without the ecash it carries, and for a reclaimed send what came back and what was claimed first */
export function toWalletOperationUpdate(operation: CashuWalletOperation): CashuWalletOperationUpdate {
	const {token, preview, inputs, ...update} = operation;
	return {...update, ...readReclaim(operation)};
}

/** What a reclaim swapped back, net of its fee, and the part of the token someone claimed before it; read from the stored JSON, so one unreadable row leaves its amounts empty rather than failing a list */
function readReclaim(operation: CashuWalletOperation): Pick<CashuWalletOperationUpdate, 'reclaimed' | 'claimed'> {
	const {state, token, preview} = operation;
	if (state !== WalletOperationState.RECLAIMED || !token || !preview) return {reclaimed: null, claimed: null};
	try {
		const swap = JSON.parse(preview) as SerializedSwapPreview;
		const taken = sumProofs(deserializeProofs(swap.inputs));
		return {
			reclaimed: Amount.from(swap.amount).toNumber(),
			claimed: getTokenMetadata(token).amount.subtract(taken).toNumber(),
		};
	} catch {
		return {reclaimed: null, claimed: null};
	}
}
