import {
	OrchardBitcoinBlockchainInfo,
	OrchardBitcoinBlockCount,
	OrchardBitcoinNetworkInfo,
	OrchardBitcoinBlock,
	OrchardBitcoinMempoolInfo,
	OrchardBitcoinTxFeeEstimate,
	OrchardBitcoinBlockTemplate,
	OrchardBitcoinOraclePrice,
	OrchardBitcoinOracleBackfillProgress,
	OrchardBitcoinOracleBackfillStream,
} from '@shared/generated.types';

export type BitcoinBlockchainInfoResponse = {
	bitcoin_blockchain_info: OrchardBitcoinBlockchainInfo;
};

export type BitcoinBlockCountResponse = {
	bitcoin_blockcount: OrchardBitcoinBlockCount;
};

export type BitcoinNetworkInfoResponse = {
	bitcoin_network_info: OrchardBitcoinNetworkInfo;
};

export type BitcoinBlockResponse = {
	bitcoin_block: OrchardBitcoinBlock;
};

export type BitcoinMempoolInfoResponse = {
	bitcoin_mempool_info: OrchardBitcoinMempoolInfo;
};

export type BitcoinTransactionFeeEstimatesResponse = {
	bitcoin_transaction_fee_estimates: OrchardBitcoinTxFeeEstimate[];
};

export type BitcoinBlockTemplateResponse = {
	bitcoin_block_template: OrchardBitcoinBlockTemplate;
};

export type BitcoinOraclePriceResponse = {
	bitcoin_oracle: OrchardBitcoinOraclePrice[];
};

export type BitcoinOracleBackfillProgressResponse = {
	bitcoin_oracle_backfill: OrchardBitcoinOracleBackfillProgress;
};

export type BitcoinOracleBackfillAbortResponse = {
	bitcoin_oracle_backfill_abort: OrchardBitcoinOracleBackfillStream;
};
