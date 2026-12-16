/* Application Dependencies */
import {loadServiceGroupsFromEnv} from '#server/modules/service-config/helpers/service-config.helpers';
/* Local Dependencies */
import type {Config} from './configuration.type.js';
import {loadOrCreateCryptoKey, generateEphemeralJwtSecret} from './crypto-key.js';
import {getDataDir, getAssetsDir, getVersion} from './configuration.helpers.js';

export const config = (): Config => {
	const data_dir = getDataDir();
	const setup_key = process.env.SETUP_KEY || process.env.ADMIN_PASSWORD;
	const crypto_key = process.env.SCHEMA_ONLY === 'true' ? '' : loadOrCreateCryptoKey();
	const jwt_mode = process.env.DEV_AUTH_BYPASS === 'true' && process.env.SCHEMA_ONLY !== 'true' ? 'persistent' : 'ephemeral';
	const jwt_secret = jwt_mode === 'persistent' ? crypto_key : generateEphemeralJwtSecret();

	const mode = {
		production: process.env.NODE_ENV === 'production',
		dev_auth_bypass: process.env.DEV_AUTH_BYPASS === 'true',
		schema_only: process.env.SCHEMA_ONLY === 'true',
		docker: process.env.DOCKER_ENV === 'true',
		version: `orchard/${getVersion()}`,
	};

	const server = {
		host: process.env.SERVER_HOST || 'localhost',
		port: process.env.SERVER_PORT || '3321',
		path: process.env.BASE_PATH || 'api',
		proxy: process.env.TOR_PROXY_SERVER || undefined,
		log: process.env.LOG_LEVEL || 'warn',
		setup_key,
		crypto_key,
		jwt_secret,
		ttl: process.env.THROTTLE_TTL || '60000',
		limit: process.env.THROTTLE_LIMIT || '20',
		compression: process.env.SERVER_COMPRESSION === 'true',
		data_dir,
		assets_dir: getAssetsDir(),
	};

	const database = {
		path: `${data_dir}/orchard.db`,
		synchronize: process.env.NODE_ENV !== 'production',
	};

	const {bitcoin, lightning, taproot_assets, cashu} = loadServiceGroupsFromEnv(process.env);

	const config = {
		mode,
		server,
		database,
		bitcoin,
		lightning,
		taproot_assets,
		cashu,
	};

	return config;
};
