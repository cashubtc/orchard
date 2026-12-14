/* Core Dependencies */
import {Logger} from '@nestjs/common';
import {Resolver, Query} from '@nestjs/graphql';
/* Local Dependencies */
import {ArkInfoService} from './arkinfo.service.js';
import {OrchardArkInfo} from './arkinfo.model.js';

@Resolver()
export class ArkInfoResolver {
	private readonly logger = new Logger(ArkInfoResolver.name);

	constructor(private arkInfoService: ArkInfoService) {}

	@Query(() => OrchardArkInfo, {description: 'Get the Ark server parameters of the configured wallet'})
	async ark_info(): Promise<OrchardArkInfo> {
		const tag = 'GET { ark_info }';
		this.logger.debug(tag);
		return await this.arkInfoService.getArkInfo(tag);
	}
}
