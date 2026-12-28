/* Application Dependencies */
import type {Config} from '#server/config/configuration.type';
import {MintDatabaseType} from '#server/modules/cashu/mintdb/cashumintdb.enums';
import {OrchardErrorCode} from '#server/modules/error/error.types';
import {isValueSensitive, maskSensitiveValue} from '#server/modules/setting/setting.helpers';

/* Native Dependencies */
import {ServiceKind, ServiceSource} from '#server/modules/service-config/enums/service-config.enums';
import {MINT_DATABASE_DOCKER_HINT, SERVICE_DEFINITIONS} from '#server/modules/service-config/constants/service-config.constants';
import {SERVICE_FIELD_LABELS, SERVICE_REDACTED} from '#server/modules/service-config/constants/service-test.constants';
import type {
	ServiceConfig,
	ServiceDefinition,
	ServiceField,
	ServiceFieldName,
	ServiceGroup,
	ServiceStored,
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

/** How messages name a field: by its env variable when env owns the service, otherwise by its label. */
export function getServiceFieldName(definition: ServiceDefinition, name: ServiceFieldName, source: ServiceSource): string {
	return (source === ServiceSource.environment && getServiceVariable(definition, name)) || SERVICE_FIELD_LABELS[name];
}

/** Settings row that stores one of a service's fields, or its on/off switch. */
export function getServiceSettingKey(service: ServiceKind, name: ServiceFieldName | 'enabled'): string {
	return `service.${service}.${name}`;
}

/** Whether a field's value is masked and encrypted at rest; an unset value has nothing to hide. */
export function isServiceValueHidden(field: ServiceField, value: string | null | undefined): boolean {
	return !!value && !!field.hidden && isValueSensitive(field.hidden, value);
}

/** A field's value as an admin sees it: masked when hidden, as typed otherwise, null when unset. */
export function maskServiceValue(field: ServiceField, value: string | null | undefined): string | null {
	if (!value) return null;
	return isServiceValueHidden(field, value) ? maskSensitiveValue(value) : value;
}

/** A failed read or write of a stored connection, naming the database error but no value. */
export function createServiceStorageError(service: ServiceKind, error: any): {code: OrchardErrorCode; details: string} {
	const reason = error?.code ?? error?.message ?? error;
	return {code: OrchardErrorCode.SettingError, details: `Stored ${service} connection unavailable (${reason}) — check orchard.db`};
}

/** Raw values of one service, keyed by config key. */
export function readServiceValues(definition: ServiceDefinition, env: NodeJS.ProcessEnv): ServiceValues {
	return Object.fromEntries(definition.fields.map((field) => [field.config, env[field.env]]));
}

/** Typed-in or stored values of one service, keyed by config key; a field left out or empty stays missing. */
export function readServiceInput(definition: ServiceDefinition, input: ServiceInputValues | ServiceStored['values']): ServiceValues {
	return Object.fromEntries(definition.fields.map((field) => [field.config, input[field.name]?.toString() || undefined]));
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

/** Who owns a service: env when its type variable is set, otherwise Orchard when it stores a type. */
export function resolveServiceSource(definition: ServiceDefinition, env: NodeJS.ProcessEnv, stored_type?: string | null): ServiceSource {
	const type_variable = getServiceVariable(definition, 'type');
	if (type_variable && env[type_variable]) return ServiceSource.environment;
	return stored_type ? ServiceSource.orchard : ServiceSource.none;
}

/** RPC host variables set in env without their type variable, so env does not own the service. */
export function findStrayServiceHosts(env: NodeJS.ProcessEnv): ServiceStrayHost[] {
	return Object.values(SERVICE_DEFINITIONS).flatMap((definition) => {
		const host_variable = getServiceVariable(definition, 'host');
		const type_variable = getServiceVariable(definition, 'type');
		if (!host_variable || !type_variable || !env[host_variable] || env[type_variable]) return [];
		return [{host_variable, type_variable}];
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
