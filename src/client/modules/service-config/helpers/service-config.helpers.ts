/* Native Dependencies */
import {SERVICE_CONFIG_TYPE_NAMES} from '@client/modules/service-config/constants/service-config.constants';
/* Shared Dependencies */
import type {ServiceKind} from '@shared/generated.types';

/** Display name of a service's type; null when the type is unset or not one the service has. */
export function getServiceConfigTypeName(service: ServiceKind, type: string | null): string | null {
	return (type && SERVICE_CONFIG_TYPE_NAMES[service][type]) || null;
}

/** Every type a service can have as one phrase, e.g. "CDK or Nutshell". */
export function getServiceConfigTypeOptions(service: ServiceKind): string {
	return Object.values(SERVICE_CONFIG_TYPE_NAMES[service]).join(' or ');
}
