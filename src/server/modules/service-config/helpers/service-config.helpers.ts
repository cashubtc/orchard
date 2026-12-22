/* Application Dependencies */
import type {Config} from '#server/config/configuration.type';
import {MintDatabaseType} from '#server/modules/cashu/mintdb/cashumintdb.enums';

/* Native Dependencies */
import {ServiceKind, ServiceSource} from '#server/modules/service-config/enums/service-config.enums';
import {MINT_DATABASE_DOCKER_HINT, SERVICE_DEFINITIONS} from '#server/modules/service-config/constants/service-config.constants';
import {SERVICE_REDACTED} from '#server/modules/service-config/constants/service-test.constants';
import type {
	ServiceConfig,
	ServiceDefinition,
	ServiceFieldName,
	ServiceGroup,
	ServiceStrayHost,
	ServiceValidationOptions,
	ServiceValues,
} from '#server/modules/service-config/types/service-config.types';
import type {ServiceInputValues} from '#server/modules/service-config/types/service-test.types';

/** A leading scheme, or `://` anywhere; a single letter is a Windows drive */
const MINT_DATABASE_SCHEME_REGEX = /^[a-z][a-z\d+.-]+:|:\/\//i;

/** Env variable that carries one of a service's fields. */
export function getServiceVariable(definition: ServiceDefinition, name: ServiceFieldName): string | undefined {
	return definition.fields.find((field) => field.name === name)?.env;
}

/** Raw values of one service, keyed by config key. */
export function readServiceValues(definition: ServiceDefinition, env: NodeJS.ProcessEnv): ServiceValues {
	return Object.fromEntries(definition.fields.map((field) => [field.config, env[field.env]]));
}

/** Typed-in values of one service, keyed by config key; a field left out stays missing. */
export function readServiceInput(definition: ServiceDefinition, input: ServiceInputValues): ServiceValues {
	return Object.fromEntries(definition.fields.map((field) => [field.config, input[field.name]?.toString()]));
}

/** Derive dependent values; every source of raw values goes through here. */
export function normalizeServiceConfig(service: ServiceKind, values: ServiceValues): ServiceConfig {
	if (service !== ServiceKind.mint) return {...values};
	return {
		...values,
		database_type: getMintDatabaseType(values.database),
		rpc_mtls: getMintRpcMtls(values),
	};
}

/** Config groups of every service, built from env. */
export function loadServiceGroupsFromEnv(env: NodeJS.ProcessEnv): Pick<Config, ServiceGroup> {
	const groups = Object.values(SERVICE_DEFINITIONS).map((definition) => [
		definition.group,
		normalizeServiceConfig(definition.service, readServiceValues(definition, env)),
	]);
	return Object.fromEntries(groups) as Pick<Config, ServiceGroup>;
}

/** Who owns a service: env when its type variable is set, otherwise nobody until Orchard stores one. */
export function resolveServiceSource(definition: ServiceDefinition, env: NodeJS.ProcessEnv): ServiceSource {
	const type_variable = getServiceVariable(definition, 'type');
	return type_variable && env[type_variable] ? ServiceSource.environment : ServiceSource.none;
}

/** Services whose RPC host is set in env without their type, so env does not own them. */
export function findStrayServiceHosts(env: NodeJS.ProcessEnv): ServiceStrayHost[] {
	return Object.values(SERVICE_DEFINITIONS).flatMap((definition) => {
		const host_variable = getServiceVariable(definition, 'host');
		const type_variable = getServiceVariable(definition, 'type');
		if (!host_variable || !type_variable || !env[host_variable] || env[type_variable]) return [];
		return [{service: definition.service, host_variable, type_variable}];
	});
}

/** Why a normalized group cannot run, or null when it can or has no type. */
export function validateServiceConfig(service: ServiceKind, group: ServiceConfig, options: ServiceValidationOptions): string | null {
	if (!group.type) return null;
	const type_error = validateServiceType(service, group, options);
	if (type_error || service !== ServiceKind.mint) return type_error;
	return validateMintDatabase(group, options);
}

/** Why the type a group has cannot be used, or null when it can. */
export function validateServiceType(
	service: ServiceKind,
	group: ServiceConfig,
	options: Pick<ServiceValidationOptions, 'name'>,
): string | null {
	return SERVICE_DEFINITIONS[service].types.includes(String(group.type)) ? null : `Invalid ${options.name('type')}: ${group.type}`;
}

/** Why a mint group's database cannot be opened, never quoting it; null when it is a connection URL or an existing sqlite file. */
export function validateMintDatabase(group: ServiceConfig, options: ServiceValidationOptions): string | null {
	const database = group.database;
	if (!database) return `${options.name('database')} not configured`;
	if (group.database_type !== MintDatabaseType.sqlite || options.fileExists(String(database))) return null;
	if (MINT_DATABASE_SCHEME_REGEX.test(String(database)))
		return `Unknown ${options.name('database')} scheme — use postgres:// or postgresql://`;
	const hint = options.docker ? MINT_DATABASE_DOCKER_HINT : '';
	return `${options.name('database')} file not found.${hint}`;
}

/** The text with everything between a URL's `://` and the last @ replaced; unchanged without both. */
export function redactServiceUrlCredentials(text: string): string {
	const end = text.lastIndexOf('@');
	if (end === -1) return text;
	return text.slice(0, end).replace(/:\/\/.*/s, `://${SERVICE_REDACTED}`) + text.slice(end);
}

/** Postgres when the database is a connection URL, otherwise a sqlite file path. */
function getMintDatabaseType(database: string | undefined): MintDatabaseType {
	return database?.match(/postgres(ql)?:\/\//) ? MintDatabaseType.postgres : MintDatabaseType.sqlite;
}

/** Explicit true/false wins; otherwise mTLS is on when key, cert and CA are all set. */
function getMintRpcMtls(values: ServiceValues): boolean {
	if (values.rpc_mtls === 'true') return true;
	if (values.rpc_mtls === 'false') return false;
	return !!(values.rpc_key && values.rpc_cert && values.rpc_ca);
}
