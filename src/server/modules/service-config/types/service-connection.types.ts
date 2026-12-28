/* Native Dependencies */
import type {ServiceKind, ServiceSource} from '#server/modules/service-config/enums/service-config.enums';
import type {ServiceFieldName} from '#server/modules/service-config/types/service-config.types';
import type {ServiceCheckResult} from '#server/modules/service-config/types/service-test.types';

/** A field as an admin sees it; a hidden value is masked, an unset one is null */
export type ServiceConnectionField = {
	name: ServiceFieldName;
	value: string | null;
	hidden: boolean;
	variable: string | null;
};

export type ServiceConnection = {
	service: ServiceKind;
	source: ServiceSource;
	enabled: boolean;
	fields: ServiceConnectionField[];
};

/** A stored row an update changed, its values masked as an admin sees them */
export type ServiceConnectionChange = {
	key: string;
	old_value: string | null;
	new_value: string | null;
};

export type ServiceConnectionUpdate = {
	updated: boolean;
	checks: ServiceCheckResult[];
	changes: ServiceConnectionChange[];
};

export type ServiceConnectionEnabledUpdate = {
	connection: ServiceConnection;
	changes: ServiceConnectionChange[];
};
