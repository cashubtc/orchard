/* Core Dependencies */
import {Logger} from '@nestjs/common';
import {Resolver, Query} from '@nestjs/graphql';
/* Local Dependencies */
import {OrchardBitcoinMempoolInfo} from './btcmempool.model.js';
import {BitcoinMempoolService} from './btcmempool.service.js';

@Resolver()
export class BitcoinMempoolResolver {
	private readonly logger = new Logger(BitcoinMempoolResolver.name);

	constructor(private bitcoinMempoolService: BitcoinMempoolService) {}

	@Query(() => OrchardBitcoinMempoolInfo, {description: 'Get the Bitcoin mempool summary'})
	async bitcoin_mempool_info(): Promise<OrchardBitcoinMempoolInfo> {
		const tag = 'GET { bitcoin_mempool_info }';
		this.logger.debug(tag);
		return await this.bitcoinMempoolService.getBitcoinMempoolInfo(tag);
	}
}
