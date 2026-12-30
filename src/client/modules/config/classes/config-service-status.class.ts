/* Shared Dependencies */
import {OrchardServiceStatus, ServiceKind, ServiceSource} from '@shared/generated.types';

export class ConfigServiceStatus implements OrchardServiceStatus {
	public service: ServiceKind;
	public enabled: boolean;
	public type: string | null;
	public source: ServiceSource;
	public database_type: string | null;
	public metrics: boolean | null;
	public error: string | null;

	constructor(oss: OrchardServiceStatus) {
		this.service = oss.service;
		this.enabled = oss.enabled;
		this.type = oss.type ?? null;
		this.source = oss.source;
		this.database_type = oss.database_type ?? null;
		this.metrics = oss.metrics ?? null;
		this.error = oss.error ?? null;
	}
}
