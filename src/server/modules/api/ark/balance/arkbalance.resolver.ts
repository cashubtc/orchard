/* Core Dependencies */
import {Logger} from '@nestjs/common';
import {Resolver, Query} from '@nestjs/graphql';
/* Local Dependencies */
import {ArkBalanceService} from './arkbalance.service.js';
import {OrchardArkBalance} from './arkbalance.model.js';

@Resolver()
export class ArkBalanceResolver {
	private readonly logger = new Logger(ArkBalanceResolver.name);

	constructor(private arkBalanceService: ArkBalanceService) {}

	@Query(() => OrchardArkBalance, {description: 'Get the off-chain and on-chain balance of the Ark wallet'})
	async ark_balance(): Promise<OrchardArkBalance> {
		const tag = 'GET { ark_balance }';
		this.logger.debug(tag);
		return await this.arkBalanceService.getArkBalance(tag);
	}
}
