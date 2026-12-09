/* Core Dependencies */
import {Injectable} from '@nestjs/common';
import {InjectRepository} from '@nestjs/typeorm';
/* Vendor Dependencies */
import {In, Repository, type EntityManager} from 'typeorm';
import {DateTime} from 'luxon';
import {Amount, JSONInt, type Proof} from '@cashu/cashu-ts';
/* Native Dependencies */
import {CashuWalletKeyedQueue} from '#server/modules/cashu/wallet/classes/cashu-wallet-keyed-queue.class';
import {WalletProofState} from '#server/modules/cashu/wallet/cashuwallet.enums';
import type {CashuWalletOperation} from '#server/modules/cashu/wallet/saga/cashuwalletoperation.entity';
import type {CashuWalletBalance} from '#server/modules/cashu/wallet/cashuwallet.types';
/* Local Dependencies */
import {CashuWalletProof} from './cashuwalletproof.entity.js';

@Injectable()
export class CashuWalletProofService {
	/** Selections per wallet, mint and unit, run one at a time so concurrent operations never pick the same proofs */
	private readonly selecting = new CashuWalletKeyedQueue();

	constructor(
		@InjectRepository(CashuWalletProof)
		private walletProofRepository: Repository<CashuWalletProof>,
	) {}

	/* *******************************************************
		Balances
	******************************************************** */

	/** Sum a user's ready proofs by mint and unit */
	public async getBalances(user_id: string): Promise<CashuWalletBalance[]> {
		const rows = await this.walletProofRepository
			.createQueryBuilder('proof')
			.select('proof.mint_id', 'mint_id')
			.addSelect('proof.unit', 'unit')
			.addSelect('SUM(proof.amount)', 'balance')
			.where('proof.user_id = :user_id', {user_id})
			.andWhere('proof.state = :state', {state: WalletProofState.READY})
			.groupBy('proof.mint_id')
			.addGroupBy('proof.unit')
			.getRawMany<CashuWalletBalance>();
		return rows.map((row) => ({...row, balance: Number(row.balance)}));
	}

	/* *******************************************************
		Proofs
	******************************************************** */

	/** Store proofs an operation produced, ready to spend or held by it in a token; a secret already stored is skipped */
	public async storeProofs(
		operation: CashuWalletOperation,
		proofs: Proof[],
		state: WalletProofState.READY | WalletProofState.HELD = WalletProofState.READY,
	): Promise<void> {
		if (proofs.length === 0) return;
		const now = DateTime.now().toUnixInteger();
		await this.walletProofRepository
			.createQueryBuilder()
			.insert()
			.into(CashuWalletProof)
			.values(
				proofs.map((proof) => ({
					secret: proof.secret,
					user_id: operation.user_id,
					mint_id: operation.mint_id,
					keyset_id: proof.id,
					unit: operation.unit,
					amount: proof.amount.toNumber(),
					c: proof.C,
					dleq: proof.dleq ? JSONInt.stringify(proof.dleq) : null,
					state,
					created_by_op_id: operation.id,
					used_by_op_id: state === WalletProofState.HELD ? operation.id : null,
					created_at: now,
					updated_at: now,
				})),
			)
			.orIgnore()
			.execute();
	}

	/** A user's ready proofs at a mint in one unit, as cashu-ts proofs */
	public async getReadyProofs(user_id: string, mint_id: string, unit: string): Promise<Proof[]> {
		const rows = await this.walletProofRepository.find({where: {user_id, mint_id, unit, state: WalletProofState.READY}});
		return rows.map((row) => this.toProof(row));
	}

	/** The proofs an operation holds out of the wallet, a sent token's, as cashu-ts proofs */
	public async getHeldProofs(operation_id: string): Promise<Proof[]> {
		const rows = await this.walletProofRepository.find({where: {used_by_op_id: operation_id, state: WalletProofState.HELD}});
		return rows.map((row) => this.toProof(row));
	}

	/** Mark the proofs an operation holds spent, once its token is claimed or reclaimed */
	public async spendHeldProofs(operation_id: string): Promise<void> {
		await this.walletProofRepository.update(
			{used_by_op_id: operation_id, state: WalletProofState.HELD},
			{state: WalletProofState.SPENT, updated_at: DateTime.now().toUnixInteger()},
		);
	}

	/** A stored proof in cashu-ts form */
	private toProof(row: CashuWalletProof): Proof {
		return {
			id: row.keyset_id,
			amount: Amount.from(row.amount),
			secret: row.secret,
			C: row.c,
			...(row.dleq ? {dleq: JSONInt.parse(row.dleq) as Proof['dleq']} : {}),
		};
	}

	/* *******************************************************
		Inputs
	******************************************************** */

	/** Run a selection over a user's ready proofs at one mint and unit, one selection at a time per wallet, mint and unit */
	public withReadyProofs<T>(user_id: string, mint_id: string, unit: string, select: (ready: Proof[]) => Promise<T>): Promise<T> {
		return this.selecting.run(`${user_id}:${mint_id}:${unit}`, async () => select(await this.getReadyProofs(user_id, mint_id, unit)));
	}

	/** Lock an operation's inputs in the caller's transaction; false when another operation took one first */
	public async lockInputs(manager: EntityManager, operation_id: string, proofs: Pick<Proof, 'secret'>[]): Promise<boolean> {
		const secrets = proofs.map((proof) => proof.secret);
		const result = await manager.update(
			CashuWalletProof,
			{secret: In(secrets), state: WalletProofState.READY},
			{state: WalletProofState.INFLIGHT, used_by_op_id: operation_id, updated_at: DateTime.now().toUnixInteger()},
		);
		return result.affected === secrets.length;
	}

	/** Mark an operation's inputs spent once the mint has taken them */
	public async spendInputs(operation_id: string): Promise<void> {
		await this.walletProofRepository.update(
			{used_by_op_id: operation_id, state: WalletProofState.INFLIGHT},
			{state: WalletProofState.SPENT, updated_at: DateTime.now().toUnixInteger()},
		);
	}

	/** Give an operation's inputs back once they're known unspent; any the mint reports spent are marked spent */
	public async releaseInputs(operation_id: string, spent_secrets: string[] = []): Promise<void> {
		const now = DateTime.now().toUnixInteger();
		if (spent_secrets.length > 0) {
			await this.walletProofRepository.update(
				{used_by_op_id: operation_id, state: WalletProofState.INFLIGHT, secret: In(spent_secrets)},
				{state: WalletProofState.SPENT, updated_at: now},
			);
		}
		await this.walletProofRepository.update(
			{used_by_op_id: operation_id, state: WalletProofState.INFLIGHT},
			{state: WalletProofState.READY, used_by_op_id: null, updated_at: now},
		);
	}
}
