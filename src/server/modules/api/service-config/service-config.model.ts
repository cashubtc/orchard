/* Core Dependencies */
import {Field, Int, ObjectType} from '@nestjs/graphql';

/* Application Dependencies */
import {ServiceKind, ServiceSource} from '#server/modules/service-config/enums/service-config.enums';
import {ServiceCheckOutcome, ServiceCheckTarget} from '#server/modules/service-config/enums/service-test.enums';
import type {ServiceState} from '#server/modules/service-config/types/service-config.types';
import type {ServiceCheckResult} from '#server/modules/service-config/types/service-test.types';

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

@ObjectType({description: 'Result of testing one connection of a service; carries no credentials'})
export class OrchardServiceCheck {
	@Field(() => ServiceCheckTarget)
	target: ServiceCheckTarget;

	@Field(() => ServiceCheckOutcome)
	outcome: ServiceCheckOutcome;

	@Field(() => String)
	title: string;

	@Field(() => String, {nullable: true, description: 'Where the test connected; null when the input was rejected first'})
	address: string | null;

	@Field(() => String, {nullable: true, description: 'What went wrong, redacted; null when connected'})
	diagnostic: string | null;

	@Field(() => [String], {description: 'Input fields to highlight, named as in ServiceConnectionInput'})
	fields: string[];

	@Field(() => String, {nullable: true, description: 'Alias of the node or name of the mint that answered'})
	name: string | null;

	@Field(() => String, {nullable: true})
	version: string | null;

	@Field(() => String, {nullable: true, description: 'Bitcoin network, in the words of the service that answered'})
	network: string | null;

	@Field(() => Int, {nullable: true})
	block_height: number | null;

	constructor(result: ServiceCheckResult) {
		this.target = result.target;
		this.outcome = result.outcome;
		this.title = result.title;
		this.address = result.address;
		this.diagnostic = result.diagnostic;
		this.fields = result.fields;
		this.name = result.name;
		this.version = result.version;
		this.network = result.network;
		this.block_height = result.block_height;
	}
}
