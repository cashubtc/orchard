/* Core Dependencies */
import {expect} from '@jest/globals';
/* Application Dependencies */
import {OrchardErrorCode} from '#server/modules/error/error.types';
/* Native Dependencies */
import {ServiceKind, ServiceSource} from '#server/modules/service-config/enums/service-config.enums';
import {SERVICE_DEFINITIONS} from '#server/modules/service-config/constants/service-config.constants';
import type {ServiceField} from '#server/modules/service-config/types/service-config.types';
/* Local Dependencies */
import {
	createServiceStorageError,
	findStrayServiceHosts,
	getServiceFieldName,
	getServiceSettingKey,
	getServiceVariable,
	isServiceValueHidden,
	maskServiceValue,
	normalizeServiceConfig,
	readServiceInput,
	readServiceValues,
	redactServiceUrlCredentials,
	resolveServiceSource,
	validateServiceConfig,
} from './service-config.helpers.js';

const TYPE_VARIABLES: [ServiceKind, string, string][] = [
	[ServiceKind.bitcoin, 'BITCOIN_TYPE', 'core'],
	[ServiceKind.lightning, 'LIGHTNING_TYPE', 'lnd'],
	[ServiceKind.taproot_assets, 'TAPROOT_ASSETS_TYPE', 'tapd'],
	[ServiceKind.mint, 'MINT_TYPE', 'cdk'],
];

const HOST_VARIABLES: [ServiceKind, string, string][] = [
	[ServiceKind.bitcoin, 'BITCOIN_RPC_HOST', 'BITCOIN_TYPE'],
	[ServiceKind.lightning, 'LIGHTNING_RPC_HOST', 'LIGHTNING_TYPE'],
	[ServiceKind.taproot_assets, 'TAPROOT_ASSETS_RPC_HOST', 'TAPROOT_ASSETS_TYPE'],
	[ServiceKind.mint, 'MINT_RPC_HOST', 'MINT_TYPE'],
];

describe('resolveServiceSource', () => {
	it.each(TYPE_VARIABLES)('%s is owned by env when %s is set', (service, variable, value) => {
		expect(resolveServiceSource(SERVICE_DEFINITIONS[service], {[variable]: value})).toBe(ServiceSource.environment);
	});

	it.each(TYPE_VARIABLES)('%s has no owner when %s is unset', (service) => {
		expect(resolveServiceSource(SERVICE_DEFINITIONS[service], {})).toBe(ServiceSource.none);
	});

	it.each(TYPE_VARIABLES)('%s has no owner when %s is empty', (service, variable) => {
		expect(resolveServiceSource(SERVICE_DEFINITIONS[service], {[variable]: ''})).toBe(ServiceSource.none);
	});

	it.each(TYPE_VARIABLES)('%s is owned by Orchard when a type is stored and %s is unset', (service, variable, value) => {
		expect(resolveServiceSource(SERVICE_DEFINITIONS[service], {}, value)).toBe(ServiceSource.orchard);
		expect(resolveServiceSource(SERVICE_DEFINITIONS[service], {[variable]: value}, value)).toBe(ServiceSource.environment);
		expect(resolveServiceSource(SERVICE_DEFINITIONS[service], {}, '')).toBe(ServiceSource.none);
	});

	it('ignores other services and non-type variables', () => {
		const env = {BITCOIN_TYPE: 'core', MINT_DATABASE: '/data/mint.sqlite3', MINT_RPC_CA: '/secrets/ca'};
		expect(resolveServiceSource(SERVICE_DEFINITIONS[ServiceKind.bitcoin], env)).toBe(ServiceSource.environment);
		expect(resolveServiceSource(SERVICE_DEFINITIONS[ServiceKind.mint], env)).toBe(ServiceSource.none);
	});
});

describe('getServiceSettingKey', () => {
	it('names the row of a field and of the switch', () => {
		expect(getServiceSettingKey(ServiceKind.taproot_assets, 'macaroon')).toBe('service.taproot_assets.macaroon');
		expect(getServiceSettingKey(ServiceKind.mint, 'enabled')).toBe('service.mint.enabled');
	});

	it('leaves every service field room next to the switch', () => {
		const names = Object.values(SERVICE_DEFINITIONS).flatMap(({fields}) => fields.map((field): string => field.name));
		expect(names).not.toContain('enabled');
	});
});

describe('getServiceFieldName', () => {
	it('names the variable only when env owns the service', () => {
		const definition = SERVICE_DEFINITIONS[ServiceKind.mint];
		expect(getServiceFieldName(definition, 'database', ServiceSource.environment)).toBe('MINT_DATABASE');
		expect(getServiceFieldName(definition, 'database', ServiceSource.orchard)).toBe('Database');
	});
});

describe('maskServiceValue', () => {
	const BULLETS = '\u2022\u2022\u2022\u2022';
	const CONTENT_FIELDS = ['macaroon', 'cert', 'key', 'ca', 'database', 'database_ca', 'database_cert', 'database_key'];
	const FIELDS = Object.values(SERVICE_DEFINITIONS).flatMap(({service, fields}) =>
		fields.map((field): [ServiceKind, string, ServiceField] => [service, field.name, field]),
	);

	it.each(FIELDS)('hides %s %s by its rule', (_service, name, field) => {
		const is_content = CONTENT_FIELDS.includes(name);
		const is_hidden = is_content || name === 'password';
		expect(isServiceValueHidden(field, 'content')).toBe(is_hidden);
		expect(maskServiceValue(field, 'content')).toBe(is_hidden ? BULLETS : 'content');
		expect(isServiceValueHidden(field, '/secrets/file')).toBe(name === 'password');
		expect(maskServiceValue(field, '/secrets/file')).toBe(name === 'password' ? BULLETS : '/secrets/file');
	});

	it.each([undefined, null, ''])('has nothing to hide in %p', (value) => {
		const password = SERVICE_DEFINITIONS[ServiceKind.bitcoin].fields.find((field) => field.name === 'password');
		expect(isServiceValueHidden(password, value)).toBe(false);
		expect(maskServiceValue(password, value)).toBeNull();
	});

	it('hides a postgres URL', () => {
		const database = SERVICE_DEFINITIONS[ServiceKind.mint].fields.find((field) => field.name === 'database');
		expect(maskServiceValue(database, 'postgres://u:hunter2@db/mint')).toBe(BULLETS);
	});
});

describe('createServiceStorageError', () => {
	it.each([
		[Object.assign(new Error('disk I/O error'), {code: 'SQLITE_IOERR'}), 'SQLITE_IOERR'],
		[new Error('no such table: settings'), 'no such table: settings'],
	])('names the reason in %p', (error, reason) => {
		expect(createServiceStorageError(ServiceKind.mint, error)).toEqual({
			code: OrchardErrorCode.SettingError,
			details: `Stored mint connection unavailable (${reason}) — check orchard.db`,
		});
	});
});

describe('findStrayServiceHosts', () => {
	it.each(HOST_VARIABLES)('flags %s when %s is set without %s', (_service, host_variable, type_variable) => {
		expect(findStrayServiceHosts({[host_variable]: 'host'})).toEqual([{host_variable, type_variable}]);
	});

	it.each(HOST_VARIABLES)('stays silent for %s when its type is also set', (_service, host_variable, type_variable) => {
		expect(findStrayServiceHosts({[host_variable]: 'host', [type_variable]: 'x'})).toEqual([]);
	});

	it('stays silent for the path variables compose always injects', () => {
		const env = {
			LIGHTNING_MACAROON: '/secrets/lnd.macaroon',
			LIGHTNING_CERT: '/secrets/lnd.cert',
			TAPROOT_ASSETS_MACAROON: '/secrets/tapd.macaroon',
			MINT_DATABASE: '/data/mint.sqlite3',
			MINT_RPC_CA: '/secrets/ca.pem',
			MINT_RPC_CERT: '/secrets/client.pem',
			MINT_RPC_KEY: '/secrets/client.key',
		};
		expect(findStrayServiceHosts(env)).toEqual([]);
	});
});

describe('normalizeServiceConfig', () => {
	it('passes non-mint values through unchanged', () => {
		expect(normalizeServiceConfig(ServiceKind.bitcoin, {type: 'core', host: 'bitcoind'})).toEqual({type: 'core', host: 'bitcoind'});
	});

	it('derives the mint database type and mTLS flag', () => {
		const values = readServiceValues(SERVICE_DEFINITIONS[ServiceKind.mint], {
			MINT_DATABASE: 'postgres://db',
			MINT_RPC_KEY: 'k',
			MINT_RPC_CERT: 'c',
			MINT_RPC_CA: 'a',
		});
		expect(normalizeServiceConfig(ServiceKind.mint, values)).toEqual(
			expect.objectContaining({database_type: 'postgres', rpc_mtls: true}),
		);
	});
});

describe('readServiceInput', () => {
	it('keys typed values by config key and leaves the rest missing', () => {
		const values = readServiceInput(SERVICE_DEFINITIONS[ServiceKind.mint], {type: 'cdk', host: 'mint', port: null, mtls: false});
		expect(values).toEqual(expect.objectContaining({type: 'cdk', rpc_host: 'mint', rpc_mtls: 'false'}));
		expect(values.rpc_port).toBeUndefined();
		expect(values.database).toBeUndefined();
	});

	it('drops fields the service lacks', () => {
		expect(Object.keys(readServiceInput(SERVICE_DEFINITIONS[ServiceKind.bitcoin], {macaroon: 'x'}))).not.toContain('macaroon');
	});

	it.each([
		[true, true],
		[false, false],
		[null, true],
	])('turns typed mTLS %p into %p when every credential is given', (mtls, rpc_mtls) => {
		const values = readServiceInput(SERVICE_DEFINITIONS[ServiceKind.mint], {ca: 'a', cert: 'c', key: 'k', mtls});
		expect(normalizeServiceConfig(ServiceKind.mint, values).rpc_mtls).toBe(rpc_mtls);
	});
});

describe('validateServiceConfig', () => {
	const DOCKER_HINT =
		' Host paths are not visible inside the container — set MINT_DATANAME (filename) and MINT_DATADIR (host directory) so the sqlite file is mounted automatically.';

	/** Validate a group named the way env-owned services are. */
	function validate(service: ServiceKind, values: Record<string, string>, docker = false, file_exists = false): string | null {
		return validateServiceConfig(service, normalizeServiceConfig(service, values), {
			name: (field) => getServiceVariable(SERVICE_DEFINITIONS[service], field) ?? field,
			fileExists: () => file_exists,
			docker,
		});
	}

	it.each(TYPE_VARIABLES)('%s rejects an unknown type as Invalid %s', (service, variable) => {
		expect(validate(service, {type: 'knots', database: 'postgres://db'})).toBe(`Invalid ${variable}: knots`);
	});

	it.each(TYPE_VARIABLES)('%s accepts a known type', (service, _variable, type) => {
		expect(validate(service, {type, database: 'postgres://db'})).toBeNull();
	});

	it.each(TYPE_VARIABLES)('%s has nothing to check without a type', (service) => {
		expect(validate(service, {database: '/missing.sqlite3'})).toBeNull();
	});

	it('requires a mint database', () => {
		expect(validate(ServiceKind.mint, {type: 'cdk'})).toBe('MINT_DATABASE not configured');
	});

	it.each([
		'/data/mint.sqlite3',
		'C:\\mint\\db.sqlite',
		'postgresql//orchard:hunter2@db/mint',
		'postgresql//db/mint?password=hunter2',
		'host=db user=orchard password=hunter2 dbname=mint',
	])('reports the missing file %s without quoting it, with the Docker hint inside a container', (database) => {
		expect(validate(ServiceKind.mint, {type: 'nutshell', database})).toBe('MINT_DATABASE file not found.');
		expect(validate(ServiceKind.mint, {type: 'cdk', database}, true)).toBe(`MINT_DATABASE file not found.${DOCKER_HINT}`);
	});

	it.each([
		'postgre://orchard:hunter2@db/mint',
		'postgres:/orchard:hunter2@db/mint',
		'pg:orchard:hunter2@db/mint',
		'orchard:hunter2@db/mint',
		' postgre://db/mint',
		'Postgres://db/mint',
	])('names the accepted schemes for the database %p without quoting it', (database) => {
		const problem = 'Unknown MINT_DATABASE scheme — use postgres:// or postgresql://';
		expect(validate(ServiceKind.mint, {type: 'cdk', database})).toBe(problem);
		expect(validate(ServiceKind.mint, {type: 'cdk', database}, true)).toBe(problem);
	});

	it.each(['/data/mint.sqlite3', 'mint:db.sqlite3'])('accepts the existing sqlite file %s', (database) => {
		expect(validate(ServiceKind.mint, {type: 'cdk', database}, false, true)).toBeNull();
	});

	it('does not look for a postgres database on disk', () => {
		expect(validate(ServiceKind.mint, {type: 'cdk', database: 'postgres://db'}, true)).toBeNull();
	});

	it('names fields through options.name', () => {
		const group = normalizeServiceConfig(ServiceKind.mint, {type: 'cdk'});
		const error = validateServiceConfig(ServiceKind.mint, group, {
			name: (field) => `<${field}>`,
			fileExists: () => true,
			docker: false,
		});
		expect(error).toBe('<database> not configured');
	});
});

describe('redactServiceUrlCredentials', () => {
	it.each([
		['found "postgre://orchard:hunter2@db/mint"', 'found "postgre://[redacted]@db/mint"'],
		['found "postgre://orchard:hun/t@er 2@db/mint"', 'found "postgre://[redacted]@db/mint"'],
		['a://orchard:hunter2@db and b://orchard:hunter2@db', 'a://[redacted]@db'],
	])('replaces the credentials in %p', (text, redacted) => {
		expect(redactServiceUrlCredentials(text)).toBe(redacted);
	});

	it.each(['found "/data/a@b.sqlite3"', 'use postgres:// or postgresql://'])('leaves %p as it is', (text) => {
		expect(redactServiceUrlCredentials(text)).toBe(text);
	});
});
