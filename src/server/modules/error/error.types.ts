export enum OrchardErrorCode {
	// Orchard Level Errors
	StatusError = 10001,
	AuthenticationError = 10002,
	AuthenticationExpiredError = 10003,
	PublicAssetError = 10004,
	ThrottlerError = 10005,
	InitializationKeyError = 10006,
	UniqueUsernameError = 10007,
	InvalidPasswordError = 10008,
	AuthorizationError = 10009,
	InitializationError = 10010,
	SignupError = 10011,
	// Bitcoin Level Errors
	BitcoinRPCError = 20001,
	BitcoinAnalyticsError = 20002,
	// Lightning Level Errors
	LightningRpcConnectionError = 30001,
	LightningRpcActionError = 30002,
	LightningAnalyticsError = 30003,
	// what will 300003 be?
	LightningSupportError = 30004,
	// Mint Level Errors
	MintPublicApiError = 40001,
	MintDatabaseConnectionError = 40002,
	MintDatabaseSelectError = 40003,
	MintSupportError = 40004,
	MintRpcConnectionError = 40005,
	MintRpcActionError = 40006,
	MintRpcInternalError = 40007,
	MintRpcInvalidArgumentError = 40008,
	MintDatabaseBackupError = 40009,
	MintDatabaseRestoreError = 40010,
	MintDatabaseRestoreInvalidError = 40011,
	MintAnalyticsError = 40012,
	MintMetricsError = 40013,
	MintUnitInvalidError = 40014,
	// Ecash Level Errors

	// AI Level Errors
	AiError = 50001,
	AiStreamError = 50002,
	AiStreamParseError = 50003,
	AiAssistantNotFoundError = 50004,
	AgentError = 50005,
	AgentNotFoundError = 50006,
	AgentDeleteError = 50007,
	// Taproot Assets Level Errors
	TaprootAssetsRpcConnectionError = 60001,
	TaprootAssetsRpcActionError = 60002,
	// 60003
	TaprootAssetsSupportError = 60004,
	// User Level Errors
	UserError = 70001,
	UserInvalidOperationError = 70002,
	// Invite Level Errors
	InviteError = 80001,
	InviteNoAdminError = 80002,
	InviteInvalidError = 80003,
	// Settings Level Errors
	SettingError = 90001,
	// Event Log Level Errors
	EventLogError = 100001,
	// System Metrics Level Errors
	SystemMetricsError = 110001,
	SystemInfoError = 110002,
	// Ecash Wallet Level Errors
	EcashWalletError = 120001,
	// Ark Level Errors
	ArkRpcConnectionError = 130001,
	ArkRpcActionError = 130002,
	ArkAuthError = 130003,
}
