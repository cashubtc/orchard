/* Application Dependencies */
import type {SettingSensitivity} from '#server/modules/setting/setting.enums';

/* Native Dependencies */
import type {ServiceKind, ServiceSource} from '#server/modules/service-config/enums/service-config.enums';

export type ServiceGroup = 'bitcoin' | 'lightning' | 'taproot_assets' | 'cashu';
export type ServiceFieldName =
	| 'type'
	| 'host'
	| 'port'
	| 'user'
	| 'password'
	| 'macaroon'
	| 'cert'
	| 'key'
	| 'ca'
	| 'mtls'
	| 'api'
	| 'database'
	| 'database_ca'
	| 'database_cert'
	| 'database_key'
	| 'metrics';
export type ServiceField = {
	name: ServiceFieldName;
	config: string;
	env: string;
	/** When the value is masked and encrypted at rest; never when left out */
	hidden?: SettingSensitivity;
};
export type ServiceDefinition = {
	service: ServiceKind;
	group: ServiceGroup;
	types: string[];
	fields: ServiceField[];
};
export type ServiceStrayHost = {
	host_variable: string;
	type_variable: string;
};
export type ServiceValues = Record<string, string | undefined>;
export type ServiceConfig = Record<string, string | boolean | undefined>;
/** A connection as Orchard stores it: a field is empty when unset and null when it can't be decrypted */
export type ServiceStored = {
	enabled: boolean;
	values: Partial<Record<ServiceFieldName, string | null>>;
};
/** What the owner of a service configured, or why it can't be read */
export type ServiceOwned = {
	source: ServiceSource;
	values: ServiceValues;
	error: string | null;
};
export type ServiceValidationOptions = {
	name: (field: ServiceFieldName) => string;
	fileExists: (path: string) => boolean;
	docker: boolean;
};
export type ServiceState = {
	service: ServiceKind;
	enabled: boolean;
	type: string | null;
	source: ServiceSource;
	database_type: string | null;
	metrics: boolean | null;
	error: string | null;
};
