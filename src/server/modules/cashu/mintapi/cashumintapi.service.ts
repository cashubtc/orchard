/* Core Dependencies */
import {Injectable} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
/* Application Dependencies */
import {FetchService} from '#server/modules/fetch/fetch.service';
/* Native Dependencies */
import {fetchCashuMintInfo} from '#server/modules/cashu/mintapi/helpers/cashumintapi.helpers';
/* Local Dependencies  */
import type {CashuMintInfo} from './cashumintapi.types.js';

@Injectable()
export class CashuMintApiService {
	constructor(
		private configService: ConfigService,
		private fetchService: FetchService,
	) {}

	async getMintInfo(): Promise<CashuMintInfo> {
		return fetchCashuMintInfo(this.fetchService, this.configService.get('cashu.api'));
	}
}
