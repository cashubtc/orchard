/* Core Dependencies */
import {Logger, UseInterceptors} from '@nestjs/common';
import {Args, Mutation, Query, Resolver} from '@nestjs/graphql';

/* Application Dependencies */
import {Roles} from '#server/modules/auth/decorators/auth.decorator';
import {LogEvent} from '#server/modules/event/event.decorator';
import {EventLogType} from '#server/modules/event/event.enums';
import {ServiceKind} from '#server/modules/service-config/enums/service-config.enums';
import {ServiceConfigService} from '#server/modules/service-config/service-config.service';
import {ServiceTestService} from '#server/modules/service-config/service-test.service';
import {UserRole} from '#server/modules/user/user.enums';

/* Local Dependencies */
import {ServiceConnectionInput} from './service-config.input.js';
import {ServiceConfigInterceptor} from './service-config.interceptor.js';
import {
	OrchardServiceCheck,
	OrchardServiceConnection,
	OrchardServiceConnectionUpdate,
	OrchardServiceStatus,
} from './service-config.model.js';
import {ApiServiceConfigService} from './service-config.service.js';

@Resolver()
export class ServiceConfigResolver {
	private readonly logger = new Logger(ServiceConfigResolver.name);

	constructor(
		private serviceConfigService: ServiceConfigService,
		private serviceTestService: ServiceTestService,
		private apiServiceConfigService: ApiServiceConfigService,
	) {}

	/** Service flags for navigation; any authenticated user. */
	@Query(() => [OrchardServiceStatus], {description: 'Get whether each service is on and who owns it'})
	service_status(): OrchardServiceStatus[] {
		this.logger.debug('GET { service_status }');
		return this.serviceConfigService.getStatus().map((state) => new OrchardServiceStatus(state));
	}

	/** Connection test; the log line leaves the values out. */
	@Roles(UserRole.ADMIN)
	@Mutation(() => [OrchardServiceCheck], {
		description: 'Test each connection of a service; stores nothing and leaves the running service alone',
	})
	async service_connection_test(
		@Args('service', {type: () => ServiceKind, description: 'Service to test'}) service: ServiceKind,
		@Args('values', {
			type: () => ServiceConnectionInput,
			nullable: true,
			description: 'Values to test on their own; the service is tested as configured when left out',
		})
		values?: ServiceConnectionInput,
	): Promise<OrchardServiceCheck[]> {
		this.logger.debug('MUTATION { service_connection_test }');
		const results = await this.serviceTestService.test(service, values);
		return results.map((result) => new OrchardServiceCheck(result));
	}

	/** Every service's connection, whoever owns it; admins only. */
	@Roles(UserRole.ADMIN)
	@Query(() => [OrchardServiceConnection], {description: 'Get the connection of each service, hidden values masked'})
	async service_connections(): Promise<OrchardServiceConnection[]> {
		const tag = 'GET { service_connections }';
		this.logger.debug(tag);
		return this.apiServiceConfigService.getConnections(tag);
	}

	/** Connection update; the log line leaves the values out. */
	@Roles(UserRole.ADMIN)
	@UseInterceptors(ServiceConfigInterceptor)
	@LogEvent({type: EventLogType.UPDATE, field: 'service_connection'})
	@Mutation(() => OrchardServiceConnectionUpdate, {
		description: 'Test the connection of a service, then store it and restart the service on it; refused when env owns the service',
	})
	async service_connection_update(
		@Args('service', {type: () => ServiceKind, description: 'Service to connect'}) service: ServiceKind,
		@Args('values', {type: () => ServiceConnectionInput, description: 'Every value the service needs; one left out is cleared'})
		values: ServiceConnectionInput,
		@Args('allow_unreachable', {
			type: () => Boolean,
			defaultValue: false,
			description: 'Store well-formed values even when a connection failed',
		})
		allow_unreachable: boolean,
	): Promise<OrchardServiceConnectionUpdate> {
		const tag = 'MUTATION { service_connection_update }';
		this.logger.debug(tag);
		return this.apiServiceConfigService.updateConnection(tag, service, values, allow_unreachable);
	}
}
