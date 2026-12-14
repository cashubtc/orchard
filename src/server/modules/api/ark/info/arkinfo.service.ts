/* Core Dependencies */
import {Injectable, Logger} from '@nestjs/common';
/* Application Dependencies */
import {OrchardErrorCode} from '#server/modules/error/error.types';
import {OrchardApiError} from '#server/modules/graphql/classes/orchard-error.class';
import {ErrorService} from '#server/modules/error/error.service';
import {ArkService} from '#server/modules/ark/ark/ark.service';
/* Local Dependencies */
import {OrchardArkInfo} from './arkinfo.model.js';

@Injectable()
export class ArkInfoService {
	private readonly logger = new Logger(ArkInfoService.name);

	constructor(
		private arkService: ArkService,
		private errorService: ErrorService,
	) {}

	/** Ark server parameters for the configured wallet */
	async getArkInfo(tag: string): Promise<OrchardArkInfo> {
		try {
			return new OrchardArkInfo(await this.arkService.getInfo());
		} catch (error) {
			const orchard_error = this.errorService.resolveError(this.logger, error, tag, {errord: OrchardErrorCode.ArkRpcActionError});
			throw new OrchardApiError(orchard_error);
		}
	}
}
