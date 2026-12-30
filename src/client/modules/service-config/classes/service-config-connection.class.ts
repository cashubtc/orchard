/* Native Dependencies */
import {ServiceConfigConnectionField} from '@client/modules/service-config/classes/service-config-connection-field.class';
/* Shared Dependencies */
import {OrchardServiceConnection, ServiceKind, ServiceSource} from '@shared/generated.types';

export class ServiceConfigConnection implements OrchardServiceConnection {
	public service: ServiceKind;
	public source: ServiceSource;
	public enabled: boolean;
	public fields: ServiceConfigConnectionField[];

	constructor(osc: OrchardServiceConnection) {
		this.service = osc.service;
		this.source = osc.source;
		this.enabled = osc.enabled;
		this.fields = osc.fields.map((field) => new ServiceConfigConnectionField(field));
	}
}
