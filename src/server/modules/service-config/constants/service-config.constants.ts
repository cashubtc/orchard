/* Application Dependencies */
import {BitcoinType} from '#server/modules/bitcoin/bitcoin.enums';
import {LightningType} from '#server/modules/lightning/lightning.enums';
import {TaprootAssetsType} from '#server/modules/tapass/tapass.enums';
import {MintType} from '#server/modules/cashu/cashu.enums';
import {SettingSensitivity} from '#server/modules/setting/setting.enums';

/* Native Dependencies */
import {ServiceKind} from '#server/modules/service-config/enums/service-config.enums';
import type {ServiceDefinition} from '#server/modules/service-config/types/service-config.types';

export const SERVICE_CONFIG_APPLIED = 'SERVICE_CONFIG_APPLIED';

export const MINT_DATABASE_DOCKER_HINT =
	' Host paths are not visible inside the container — set MINT_DATANAME (filename) and MINT_DATADIR (host directory) so the sqlite file is mounted automatically.';

export const SERVICE_DEFINITIONS: Record<ServiceKind, ServiceDefinition> = {
	[ServiceKind.bitcoin]: {
		service: ServiceKind.bitcoin,
		group: 'bitcoin',
		types: Object.values(BitcoinType),
		fields: [
			{name: 'type', config: 'type', env: 'BITCOIN_TYPE'},
			{name: 'host', config: 'host', env: 'BITCOIN_RPC_HOST'},
			{name: 'port', config: 'port', env: 'BITCOIN_RPC_PORT'},
			{name: 'user', config: 'user', env: 'BITCOIN_RPC_USER'},
			{name: 'password', config: 'pass', env: 'BITCOIN_RPC_PASSWORD', hidden: SettingSensitivity.ALWAYS},
		],
	},
	[ServiceKind.lightning]: {
		service: ServiceKind.lightning,
		group: 'lightning',
		types: Object.values(LightningType),
		fields: [
			{name: 'type', config: 'type', env: 'LIGHTNING_TYPE'},
			{name: 'host', config: 'host', env: 'LIGHTNING_RPC_HOST'},
			{name: 'port', config: 'port', env: 'LIGHTNING_RPC_PORT'},
			{name: 'macaroon', config: 'macaroon', env: 'LIGHTNING_MACAROON', hidden: SettingSensitivity.CONTENT},
			{name: 'cert', config: 'cert', env: 'LIGHTNING_CERT', hidden: SettingSensitivity.CONTENT},
			{name: 'key', config: 'key', env: 'LIGHTNING_KEY', hidden: SettingSensitivity.CONTENT},
			{name: 'ca', config: 'ca', env: 'LIGHTNING_CA', hidden: SettingSensitivity.CONTENT},
		],
	},
	[ServiceKind.taproot_assets]: {
		service: ServiceKind.taproot_assets,
		group: 'taproot_assets',
		types: Object.values(TaprootAssetsType),
		fields: [
			{name: 'type', config: 'type', env: 'TAPROOT_ASSETS_TYPE'},
			{name: 'host', config: 'host', env: 'TAPROOT_ASSETS_RPC_HOST'},
			{name: 'port', config: 'port', env: 'TAPROOT_ASSETS_RPC_PORT'},
			{name: 'macaroon', config: 'macaroon', env: 'TAPROOT_ASSETS_MACAROON', hidden: SettingSensitivity.CONTENT},
			{name: 'cert', config: 'cert', env: 'TAPROOT_ASSETS_CERT', hidden: SettingSensitivity.CONTENT},
		],
	},
	[ServiceKind.mint]: {
		service: ServiceKind.mint,
		group: 'cashu',
		types: Object.values(MintType),
		fields: [
			{name: 'type', config: 'type', env: 'MINT_TYPE'},
			{name: 'api', config: 'api', env: 'MINT_API'},
			{name: 'database', config: 'database', env: 'MINT_DATABASE', hidden: SettingSensitivity.CONTENT},
			{name: 'database_ca', config: 'database_ca', env: 'MINT_DATABASE_CA', hidden: SettingSensitivity.CONTENT},
			{name: 'database_cert', config: 'database_cert', env: 'MINT_DATABASE_CERT', hidden: SettingSensitivity.CONTENT},
			{name: 'database_key', config: 'database_key', env: 'MINT_DATABASE_KEY', hidden: SettingSensitivity.CONTENT},
			{name: 'host', config: 'rpc_host', env: 'MINT_RPC_HOST'},
			{name: 'port', config: 'rpc_port', env: 'MINT_RPC_PORT'},
			{name: 'mtls', config: 'rpc_mtls', env: 'MINT_RPC_MTLS'},
			{name: 'key', config: 'rpc_key', env: 'MINT_RPC_KEY', hidden: SettingSensitivity.CONTENT},
			{name: 'cert', config: 'rpc_cert', env: 'MINT_RPC_CERT', hidden: SettingSensitivity.CONTENT},
			{name: 'ca', config: 'rpc_ca', env: 'MINT_RPC_CA', hidden: SettingSensitivity.CONTENT},
			{name: 'metrics', config: 'metrics_api', env: 'MINT_METRICS_API'},
		],
	},
};
