/* Core Dependencies */
import {Injectable, Logger} from '@nestjs/common';
/* Application Dependencies */
import {OrchardErrorCode} from '#server/modules/error/error.types';
import {OrchardApiError} from '#server/modules/graphql/classes/orchard-error.class';
import {ErrorService} from '#server/modules/error/error.service';
import {ArkService} from '#server/modules/ark/ark/ark.service';
/* Local Dependencies */
import {
	OrchardArkAddress,
	OrchardArkBoard,
	OrchardArkInvoice,
	OrchardArkLightningPayment,
	OrchardArkOnchainSend,
} from './arkaction.model.js';
import type {
	ArkBoardInput,
	ArkLightningInvoiceInput,
	ArkLightningPayInput,
	ArkOffboardAllInput,
	ArkSendOnchainInput,
} from './arkaction.input.js';

@Injectable()
export class ArkActionService {
	private readonly logger = new Logger(ArkActionService.name);

	constructor(
		private arkService: ArkService,
		private errorService: ErrorService,
	) {}

	/** Create a Lightning invoice paid into the Ark wallet */
	async createLightningInvoice(tag: string, input: ArkLightningInvoiceInput): Promise<OrchardArkInvoice> {
		return this.run(tag, async () => {
			this.assertPositive(input.amount_sat);
			const result = await this.arkService.createLightningInvoice(input.amount_sat, input.description);
			return new OrchardArkInvoice(result.invoice);
		});
	}

	/** Pay a Lightning destination from the Ark wallet */
	async payLightning(tag: string, input: ArkLightningPayInput): Promise<OrchardArkLightningPayment> {
		return this.run(tag, async () => {
			if (input.amount_sat !== undefined && input.amount_sat !== null) this.assertPositive(input.amount_sat);
			const result = await this.arkService.payLightning(input.destination.trim(), input.amount_sat ?? undefined);
			return new OrchardArkLightningPayment(result.message, result.payment_hash);
		});
	}

	/** Board on-chain funds into Ark */
	async board(tag: string, input: ArkBoardInput): Promise<OrchardArkBoard> {
		return this.run(tag, async () => {
			if (input.amount_sat !== undefined && input.amount_sat !== null) this.assertPositive(input.amount_sat);
			const result = await this.arkService.board(input.amount_sat ?? undefined);
			return new OrchardArkBoard(result.amount_sat, result.movement_id, result.funding_tx.txid);
		});
	}

	/** Send an amount on-chain out of the Ark balance */
	async sendOnchain(tag: string, input: ArkSendOnchainInput): Promise<OrchardArkOnchainSend> {
		return this.run(tag, async () => {
			this.assertPositive(input.amount_sat);
			const result = await this.arkService.sendOnchain(input.destination.trim(), input.amount_sat);
			return new OrchardArkOnchainSend(result.offboard_txid);
		});
	}

	/** Offboard every VTXO */
	async offboardAll(tag: string, input: ArkOffboardAllInput): Promise<OrchardArkOnchainSend> {
		return this.run(tag, async () => {
			const result = await this.arkService.offboardAll(input.address?.trim() || undefined);
			return new OrchardArkOnchainSend(result.offboard_txid);
		});
	}

	/** Next on-chain address of the wallet */
	async getOnchainAddress(tag: string): Promise<OrchardArkAddress> {
		return this.run(tag, async () => new OrchardArkAddress((await this.arkService.getOnchainAddress()).address));
	}

	private assertPositive(amount_sat: number): void {
		if (!Number.isInteger(amount_sat) || amount_sat <= 0)
			throw {code: OrchardErrorCode.ArkRpcActionError, details: `amount_sat must be a positive integer, got ${amount_sat}`};
	}

	private async run<T>(tag: string, action: () => Promise<T>): Promise<T> {
		try {
			return await action();
		} catch (error) {
			const orchard_error = this.errorService.resolveError(this.logger, error, tag, {errord: OrchardErrorCode.ArkRpcActionError});
			throw new OrchardApiError(orchard_error);
		}
	}
}
