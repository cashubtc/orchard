/* Core Dependencies */
import {Injectable, type OnModuleInit} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
/* Application Dependencies */
import {OrchardErrorCode} from '#server/modules/error/error.types';
import {ArkType} from '#server/modules/ark/ark.enums';
import {BarkService} from '#server/modules/ark/bark/bark.service';
/* Local Dependencies */
import type {
	ArkAddress,
	ArkBalance,
	ArkInfo,
	ArkInvoice,
	ArkLightningPayment,
	ArkMovement,
	ArkOffboard,
	ArkOnchainBalance,
	ArkPendingBoard,
	ArkVtxo,
} from './ark.types.js';

/**
 * Facade over the configured Ark wallet backend (ARK_TYPE). Today the only backend is bark,
 * reached through the barkd REST API.
 */
@Injectable()
export class ArkService implements OnModuleInit {
	private type: ArkType | undefined;

	constructor(
		private configService: ConfigService,
		private barkService: BarkService,
	) {}

	public onModuleInit(): void {
		if (process.env.SCHEMA_ONLY) return;
		this.type = this.configService.get<ArkType>('ark.type');
		if (this.type === ArkType.BARK) this.barkService.initialize();
	}

	private backend(): BarkService {
		if (this.type !== ArkType.BARK) throw {code: OrchardErrorCode.ArkRpcConnectionError, details: 'ARK_TYPE is not configured'};
		return this.barkService;
	}

	/** Ark server parameters the wallet is connected to */
	async getInfo(): Promise<ArkInfo> {
		return this.backend().request<ArkInfo>('GET', '/wallet/ark-info');
	}

	/** Off-chain (VTXO) balance */
	async getBalance(): Promise<ArkBalance> {
		return this.backend().request<ArkBalance>('GET', '/wallet/balance');
	}

	/** Balance of the wallet's on-chain (boarding and offboard change) wallet */
	async getOnchainBalance(): Promise<ArkOnchainBalance> {
		return this.backend().request<ArkOnchainBalance>('GET', '/onchain/balance');
	}

	/** Wallet movements, newest first as barkd returns them */
	async getMovements(): Promise<ArkMovement[]> {
		return this.backend().request<ArkMovement[]>('GET', '/history');
	}

	/** Unspent VTXOs, or every VTXO when `all` is set */
	async getVtxos(all = false): Promise<ArkVtxo[]> {
		return this.backend().request<ArkVtxo[]>('GET', `/wallet/vtxos${all ? '?all=true' : ''}`);
	}

	/** Create a BOLT11 invoice paid into the Ark wallet */
	async createLightningInvoice(amount_sat: number, description?: string): Promise<ArkInvoice> {
		return this.backend().request<ArkInvoice>('POST', '/lightning/receives/invoice', {amount_sat, description: description ?? null});
	}

	/** Pay a BOLT11 invoice, BOLT12 offer, lightning address or LNURL from the Ark wallet */
	async payLightning(destination: string, amount_sat?: number): Promise<ArkLightningPayment> {
		return this.backend().request<ArkLightningPayment>('POST', '/lightning/pay', {destination, amount_sat: amount_sat ?? null});
	}

	/** Board on-chain funds into Ark; boards everything when no amount is given */
	async board(amount_sat?: number): Promise<ArkPendingBoard> {
		if (amount_sat === undefined) return this.backend().request<ArkPendingBoard>('POST', '/boards/board-all', {});
		return this.backend().request<ArkPendingBoard>('POST', '/boards/board-amount', {amount_sat});
	}

	/** Send an amount on-chain out of the Ark balance */
	async sendOnchain(destination: string, amount_sat: number): Promise<ArkOffboard> {
		return this.backend().request<ArkOffboard>('POST', '/wallet/send-onchain', {destination, amount_sat});
	}

	/** Offboard every VTXO, to `address` or to the wallet's own on-chain wallet */
	async offboardAll(address?: string): Promise<ArkOffboard> {
		return this.backend().request<ArkOffboard>('POST', '/wallet/offboard/all', {address: address ?? null});
	}

	/** Next on-chain address of the wallet, used to fund boards */
	async getOnchainAddress(): Promise<ArkAddress> {
		return this.backend().request<ArkAddress>('POST', '/onchain/addresses/next');
	}
}
