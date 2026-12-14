/* Core Dependencies */
import {Injectable, Logger} from '@nestjs/common';
/* Application Dependencies */
import {OrchardErrorCode} from '#server/modules/error/error.types';
import {OrchardApiError} from '#server/modules/graphql/classes/orchard-error.class';
import {ErrorService} from '#server/modules/error/error.service';
import {ArkService} from '#server/modules/ark/ark/ark.service';
import {ArkMovementSubsystem} from '#server/modules/ark/ark.enums';
/* Local Dependencies */
import {OrchardArkMovement, OrchardArkVtxo} from './arkmovement.model.js';

@Injectable()
export class ArkMovementService {
	private readonly logger = new Logger(ArkMovementService.name);

	constructor(
		private arkService: ArkService,
		private errorService: ErrorService,
	) {}

	/**
	 * Wallet movements, newest first
	 * @param {boolean} include_refresh - Include VTXO refreshes (round movements); false lists payments, boards and offboards only
	 */
	async getArkMovements(tag: string, include_refresh: boolean): Promise<OrchardArkMovement[]> {
		try {
			const movements = await this.arkService.getMovements();
			return movements
				.filter((m) => include_refresh || m.subsystem.name !== ArkMovementSubsystem.ROUND)
				.map((m) => new OrchardArkMovement(m))
				.sort((a, b) => b.created_at - a.created_at || b.id - a.id);
		} catch (error) {
			const orchard_error = this.errorService.resolveError(this.logger, error, tag, {errord: OrchardErrorCode.ArkRpcActionError});
			throw new OrchardApiError(orchard_error);
		}
	}

	/** VTXOs of the wallet, soonest expiry first */
	async getArkVtxos(tag: string, all: boolean): Promise<OrchardArkVtxo[]> {
		try {
			const vtxos = await this.arkService.getVtxos(all);
			return vtxos.map((v) => new OrchardArkVtxo(v)).sort((a, b) => a.expiry_height - b.expiry_height);
		} catch (error) {
			const orchard_error = this.errorService.resolveError(this.logger, error, tag, {errord: OrchardErrorCode.ArkRpcActionError});
			throw new OrchardApiError(orchard_error);
		}
	}
}
