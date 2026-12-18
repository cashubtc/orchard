/* Core Dependencies */
import {Field, ObjectType} from '@nestjs/graphql';

/* Application Dependencies */
import {ServiceKind, ServiceSource} from '#server/modules/service-config/enums/service-config.enums';
import type {ServiceState} from '#server/modules/service-config/types/service-config.types';

@ObjectType({description: 'Whether a service is on and who owns its connection; carries no connection values'})
export class OrchardServiceStatus {
	@Field(() => ServiceKind)
	service: ServiceKind;

	@Field(() => Boolean)
	enabled: boolean;

	@Field(() => String, {nullable: true})
	type: string | null;

	@Field(() => ServiceSource, {description: 'Who owns the connection: environment, orchard or none'})
	source: ServiceSource;

	@Field(() => String, {nullable: true, description: 'Mint only: sqlite or postgres'})
	database_type: string | null;

	@Field(() => Boolean, {nullable: true, description: 'Mint only: whether the mint exposes metrics'})
	metrics: boolean | null;

	@Field(() => String, {nullable: true, description: 'Why the configured service is held off; config only, not reachability'})
	error: string | null;

	constructor(state: ServiceState) {
		this.service = state.service;
		this.enabled = state.enabled;
		this.type = state.type;
		this.source = state.source;
		this.database_type = state.database_type;
		this.metrics = state.metrics;
		this.error = state.error;
	}
}
