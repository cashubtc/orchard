/* Core Dependencies */
import {Injectable, Logger} from '@nestjs/common';
/* Application Dependencies */
import {OrchardErrorCode} from '#server/modules/error/error.types';
import {OrchardApiError} from '#server/modules/graphql/classes/orchard-error.class';
import {ErrorService} from '#server/modules/error/error.service';
import {ArkService} from '#server/modules/ark/ark/ark.service';
/* Local Dependencies */
import {OrchardArkBalance} from './arkbalance.model.js';

@Injectable()
export class ArkBalanceService {
	private readonly logger = new Logger(ArkBalanceService.name);

	constructor(
		private arkService: ArkService,
		private errorService: ErrorService,
	) {}

	/** Off-chain and on-chain balance of the Ark wallet */
	async getArkBalance(tag: string): Promise<OrchardArkBalance> {
		try {
			const [balance, onchain] = await Promise.all([this.arkService.getBalance(), this.arkService.getOnchainBalance()]);
			return new OrchardArkBalance(balance, onchain);
		} catch (error) {
			const orchard_error = this.errorService.resolveError(this.logger, error, tag, {errord: OrchardErrorCode.ArkRpcActionError});
			throw new OrchardApiError(orchard_error);
		}
	}
}
