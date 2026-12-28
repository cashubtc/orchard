/* Application Dependencies */
import type {CredentialService} from '#server/modules/credential/credential.service';
import type {FetchService} from '#server/modules/fetch/fetch.service';
import type {PrometheusService} from '#server/modules/prometheus/prometheus.service';

/* Native Dependencies */
import type {ServiceCheckOutcome, ServiceCheckTarget} from '#server/modules/service-config/enums/service-test.enums';
import type {ServiceFieldName} from '#server/modules/service-config/types/service-config.types';

/** Connection values as an operator types them; a field left out is untouched, an empty one cleared */
export type ServiceInputValues = Partial<Record<Exclude<ServiceFieldName, 'mtls'>, string | null>> & {mtls?: boolean | null};

/** What the checks connect with */
export type ServiceCheckTools = {
	fetch_service: Pick<FetchService, 'fetchWithProxy'>;
	credential_service: CredentialService;
	prometheus_service: PrometheusService;
	assets_dir: string;
	docker: boolean;
};

/** What answered, as far as its own response says */
export type ServiceCheckIdentity = {
	name: string | null;
	version: string | null;
	network: string | null;
	block_height: number | null;
};

/** Identity fields as the far side sent them, of any type */
export type ServiceCheckAnswer = Partial<Record<keyof ServiceCheckIdentity, unknown>>;

export type ServiceCheckResult = ServiceCheckIdentity & {
	target: ServiceCheckTarget;
	outcome: ServiceCheckOutcome;
	title: string;
	address: string | null;
	diagnostic: string | null;
	fields: ServiceFieldName[];
};
