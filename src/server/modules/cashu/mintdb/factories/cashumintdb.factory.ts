/* Vendor Dependencies */
import {Client} from 'pg';
import DatabaseConstructor from 'better-sqlite3';
/* Application Dependencies */
import type {Config} from '#server/config/configuration.type';
import type {CredentialService} from '#server/modules/credential/credential.service';
/* Native Dependencies */
import {MintDatabaseType} from '#server/modules/cashu/mintdb/cashumintdb.enums';
import {getPostgresSslMode} from '#server/modules/cashu/mintdb/cashumintdb.helpers';
import type {CashuMintDatabase} from '#server/modules/cashu/mintdb/cashumintdb.types';

/** Read-only handle on the mint database: an open sqlite file, or a postgres client with `timeout_ms` to connect */
export function createCashuMintDatabase(
	config: Config['cashu'],
	credential_service: CredentialService,
	timeout_ms?: number,
): CashuMintDatabase {
	if (config.database_type === MintDatabaseType.sqlite) return createSqliteDatabase(config.database);
	return createPostgresDatabase(config, credential_service, timeout_ms);
}

/** Opens an existing sqlite file read-only, waiting out the mint's own writes */
function createSqliteDatabase(database: string): CashuMintDatabase {
	const db = new DatabaseConstructor(database, {readonly: true, fileMustExist: true});
	try {
		db.pragma('busy_timeout = 5000');
	} catch {}
	return {type: MintDatabaseType.sqlite, database: db};
}

/** A postgres client whose TLS follows the URL's sslmode; the mode is stripped from the URL when TLS config replaces it */
function createPostgresDatabase(config: Config['cashu'], credential_service: CredentialService, timeout_ms?: number): CashuMintDatabase {
	const ssl_config = getPostgresSslConfig(config, credential_service);
	const connection_string = cleanConnectionString(config.database, ssl_config);
	const client = new Client({
		connectionString: connection_string,
		ssl: ssl_config,
		connectionTimeoutMillis: timeout_ms,
	});
	return {type: MintDatabaseType.postgres, database: client};
}

/** Drops sslmode from a connection URL when an explicit TLS config is passed instead */
function cleanConnectionString(connection_string: string, ssl_config: any): string {
	if (ssl_config === undefined) return connection_string;
	return connection_string
		.replace(/[?&]sslmode=[^&]*/gi, '')
		.replace(/[?]&/, '?') // Fix if sslmode was first param: ?sslmode=x&foo=bar -> ?foo=bar
		.replace(/[?]$/, ''); // Remove trailing ? if sslmode was only param
}

/** TLS config for a verifying sslmode: the CA certificate, plus the client certificate and key when both are set */
function getVerifiedSslConfig(config: Config['cashu'], credential_service: CredentialService): Record<string, any> | true {
	const {database_ca, database_cert, database_key} = config;
	// Without a CA the pg library reports the verification failure
	if (!database_ca) return true;

	const ca_content = credential_service.loadPemOrPath(database_ca, 'mint database CA certificate');
	const ssl_config: any = {
		rejectUnauthorized: true,
		ca: ca_content,
	};
	if (database_cert && database_key) {
		ssl_config.cert = credential_service.loadPemOrPath(database_cert, 'mint database client certificate');
		ssl_config.key = credential_service.loadPemOrPath(database_key, 'mint database client key');
	}
	return ssl_config;
}

/** TLS config for the URL's sslmode: none, unverified, or verified against the configured certificates */
function getPostgresSslConfig(config: Config['cashu'], credential_service: CredentialService): any {
	switch (getPostgresSslMode(config.database)) {
		case undefined:
		case 'disable':
			return undefined;
		case 'allow':
		case 'prefer':
		case 'require':
			return {rejectUnauthorized: false};
		case 'verify-ca':
		case 'verify-full':
			return getVerifiedSslConfig(config, credential_service);
		default:
			return {rejectUnauthorized: false};
	}
}
