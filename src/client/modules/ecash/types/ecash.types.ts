import {
	OrchardCommonCount,
	OrchardEcashBalance,
	OrchardEcashMeltQuote,
	OrchardEcashMint,
	OrchardEcashMintLookup,
	OrchardEcashMintQuote,
	OrchardEcashMintStatus,
	OrchardEcashOperation,
	OrchardEcashReceiveTokenPreview,
	OrchardEcashSeed,
	OrchardEcashSendTokenPreview,
} from '@shared/generated.types';

export type EcashMintsResponse = {
	ecash_mints: OrchardEcashMint[];
};

export type EcashBalancesResponse = {
	ecash_balances: OrchardEcashBalance[];
};

export type EcashMintStatusResponse = {
	ecash_mint_status: OrchardEcashMintStatus[];
};

export type EcashSeedResponse = {
	ecash_seed: OrchardEcashSeed | null;
};

export type EcashOperationsDataResponse = {
	ecash_operations: OrchardEcashOperation[];
	ecash_operation_count: OrchardCommonCount;
};

export type EcashIssueResponse = {
	ecash_issue: OrchardEcashOperation;
};

export type EcashMintLookupResponse = {
	ecash_mint_lookup: OrchardEcashMintLookup;
};

export type EcashMintAddResponse = {
	ecash_mint_add: OrchardEcashMint;
};

export type EcashMintRemoveResponse = {
	ecash_mint_remove: boolean;
};

export type EcashMintRefreshResponse = {
	ecash_mint_refresh: OrchardEcashMintStatus;
};

export type EcashSeedRevealResponse = {
	ecash_seed_reveal: string;
};

export type EcashSeedBackupResponse = {
	ecash_seed_backup: OrchardEcashSeed;
};

export type EcashSendTokenPreviewResponse = {
	ecash_send_token_preview: OrchardEcashSendTokenPreview;
};

export type EcashSendTokenResponse = {
	ecash_send_token: OrchardEcashOperation;
};

export type EcashSendCheckResponse = {
	ecash_send_check: OrchardEcashOperation;
};

export type EcashSendReclaimResponse = {
	ecash_send_reclaim: OrchardEcashOperation;
};

export type EcashOperationResponse = {
	ecash_operation: OrchardEcashOperation;
};

export type EcashOperationTokenResponse = {
	ecash_operation_token: string;
};

export type EcashMeltQuoteNewResponse = {
	ecash_melt_quote_new: OrchardEcashMeltQuote;
};

export type EcashMeltQuotePayResponse = {
	ecash_melt_quote_pay: OrchardEcashOperation;
};

export type EcashReceiveTokenPreviewResponse = {
	ecash_receive_token_preview: OrchardEcashReceiveTokenPreview;
};

export type EcashReceiveTokenResponse = {
	ecash_receive_token: OrchardEcashOperation;
};

export type EcashMintQuoteNewResponse = {
	ecash_mint_quote_new: OrchardEcashMintQuote;
};

export type EcashMintQuoteOpenResponse = {
	ecash_mint_quote_open: OrchardEcashMintQuote;
};

export type EcashOperationWatchResponse = {
	ecash_operation_watch: OrchardEcashOperation;
};

export type EcashMintQuoteWatchResponse = {
	ecash_mint_quote_watch: OrchardEcashMintQuote;
};
