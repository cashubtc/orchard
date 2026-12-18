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
};
export type ServiceDefinition = {
	service: ServiceKind;
	group: ServiceGroup;
	types: string[];
	fields: ServiceField[];
};
export type ServiceStrayHost = {
	service: ServiceKind;
	host_variable: string;
	type_variable: string;
};
export type ServiceValues = Record<string, string | undefined>;
export type ServiceConfig = Record<string, string | boolean | undefined>;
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
