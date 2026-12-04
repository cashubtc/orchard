/* Core Dependencies */
import {Injectable} from '@nestjs/common';
import {InjectRepository} from '@nestjs/typeorm';
import {EventEmitter2} from '@nestjs/event-emitter';
/* Vendor Dependencies */
import {Repository} from 'typeorm';
import {DateTime} from 'luxon';
import {OutputData, type OperationCounters, type OutputDataLike, type Proof, type SerializedOutputData, type Wallet} from '@cashu/cashu-ts';
/* Native Dependencies */
import {CashuWalletProofService} from '#server/modules/cashu/wallet/proof/cashuwalletproof.service';
import {WalletOperationState} from '#server/modules/cashu/wallet/cashuwallet.enums';
import {describeMintError, walletError} from '#server/modules/cashu/wallet/helpers/cashuwalleterror.helpers';
import {toWalletOperationUpdate} from '#server/modules/cashu/wallet/helpers/cashuwalletoperation.helpers';
import {CASHU_WALLET_OPERATION_UPDATED} from '#server/modules/cashu/wallet/constants/cashuwallet.constants';
/* Local Dependencies */
import {CashuWalletOperation} from './cashuwalletoperation.entity.js';

@Injectable()
export class CashuWalletJournalService {
	constructor(
		@InjectRepository(CashuWalletOperation)
		private walletOperationRepository: Repository<CashuWalletOperation>,
		private cashuWalletProofService: CashuWalletProofService,
		private eventEmitter: EventEmitter2,
	) {}

	/* *******************************************************
		State
	******************************************************** */

	/** Journal a new operation and lock the proofs it spends together, refusing when another operation took one of them first */
	public open(operation: CashuWalletOperation, inputs: Pick<Proof, 'secret'>[] = []): Promise<CashuWalletOperation> {
		if (inputs.length === 0) return this.walletOperationRepository.save(operation);
		return this.walletOperationRepository.manager.transaction(async (manager) => {
			const saved = await manager.save(operation);
			if (!(await this.cashuWalletProofService.lockInputs(manager, saved.id, inputs))) {
				throw walletError('Another payment is using this ecash right now; try again');
			}
			return saved;
		});
	}

	/** Move an operation to a new state if nobody else changed it first, announcing the change without its ecash; a stale operation gets the current row, a no-op itself */
	public async transition(
		operation: CashuWalletOperation,
		state: WalletOperationState,
		changes: Partial<CashuWalletOperation> = {},
	): Promise<CashuWalletOperation> {
		const unchanged =
			operation.state === state &&
			Object.entries(changes).every(([field, value]) => operation[field as keyof CashuWalletOperation] === value);
		if (unchanged) return operation;
		const next = {...changes, state, revision: operation.revision + 1, updated_at: DateTime.now().toUnixInteger()};
		const result = await this.walletOperationRepository.update({id: operation.id, revision: operation.revision}, next);
		if (!result.affected) return this.walletOperationRepository.findOneByOrFail({id: operation.id});
		const transitioned = {...operation, ...next};
		this.eventEmitter.emit(CASHU_WALLET_OPERATION_UPDATED, toWalletOperationUpdate(transitioned));
		return transitioned;
	}

	/** Store the operation's new proofs (idempotent by secret), spend its inputs and mark it finalized with any closing changes */
	public async finalize(
		operation: CashuWalletOperation,
		proofs: Proof[],
		changes: Partial<CashuWalletOperation> = {},
	): Promise<CashuWalletOperation> {
		await this.cashuWalletProofService.storeProofs(operation, proofs);
		await this.cashuWalletProofService.spendInputs(operation.id);
		return this.transition(operation, WalletOperationState.FINALIZED, {...changes, error: null});
	}

	/** Give the operation's inputs back and mark it failed with the mint's reason, if it gave one, keeping as spent any the mint reports spent */
	public async fail(
		operation: CashuWalletOperation,
		reason: string | null,
		spent: Pick<Proof, 'secret'>[] = [],
	): Promise<CashuWalletOperation> {
		await this.cashuWalletProofService.releaseInputs(
			operation.id,
			spent.map((proof) => proof.secret),
		);
		return this.transition(operation, WalletOperationState.FAILED, {error: reason});
	}

	/** Delete an operation that holds none of the wallet and changed nothing in it, so it leaves nothing in activity */
	public async discard(operation: CashuWalletOperation): Promise<void> {
		await this.walletOperationRepository.delete({id: operation.id});
	}

	/** Keep an operation as it is with the failure recorded; reconciliation retries it */
	public wait(operation: CashuWalletOperation, error: unknown): Promise<CashuWalletOperation> {
		return this.transition(operation, operation.state, {error: describeMintError(error)});
	}

	/* *******************************************************
		Outputs
	******************************************************** */

	/** Outputs in cashu-ts storage form */
	public serializeOutputs(outputs: OutputDataLike[]): string {
		return JSON.stringify(outputs.map((output) => OutputData.serialize(output)));
	}

	/** Outputs back from storage; cashu-ts validates each one on the way */
	public deserializeOutputs(stored: string | null): OutputData[] {
		return (JSON.parse(stored ?? '[]') as SerializedOutputData[]).map((output) => OutputData.deserialize(output));
	}

	/* *******************************************************
		Restore
	******************************************************** */

	/** NUT-09: proofs the mint already signed on an operation's counters; none when it signed nothing, and `partial` allows a range it only part signed, like melt change */
	public async restore(operation: CashuWalletOperation, wallet: Wallet, partial = false): Promise<Proof[]> {
		const ranges = JSON.parse(operation.counters ?? '[]') as OperationCounters[];
		const proofs = (
			await Promise.all(ranges.map((range) => wallet.restore(range.start, range.count, {keysetId: range.keysetId})))
		).flatMap((result) => result.proofs);
		const expected = ranges.reduce((sum, range) => sum + range.count, 0);
		if (!partial && proofs.length > 0 && proofs.length !== expected) {
			throw new Error(`Mint restored ${proofs.length} of ${expected} outputs`);
		}
		return proofs;
	}

	/** Restore an operation's outputs, settling what the mint signed; `fallback` runs when it signed none, and a restore that can't be made waits */
	public restoreOr(
		operation: CashuWalletOperation,
		wallet: Wallet,
		settle: (proofs: Proof[]) => Promise<CashuWalletOperation>,
		fallback: () => Promise<CashuWalletOperation>,
		partial = false,
	): Promise<CashuWalletOperation> {
		return this.restore(operation, wallet, partial).then(
			(proofs) => (proofs.length > 0 ? settle(proofs) : fallback()),
			(restore_error) => this.wait(operation, restore_error),
		);
	}

	/** NUT-07 states of an operation's inputs, or null when the mint can't be asked; each saga decides what they mean */
	public checkInputs(wallet: Wallet, inputs: Proof[]): Promise<{unspent: Proof[]; pending: Proof[]; spent: Proof[]} | null> {
		return wallet.groupProofsByState(inputs).catch(() => null);
	}
}
