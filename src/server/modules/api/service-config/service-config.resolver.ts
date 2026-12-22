/* Core Dependencies */
import {Logger} from '@nestjs/common';
import {Args, Mutation, Query, Resolver} from '@nestjs/graphql';

/* Application Dependencies */
import {Roles} from '#server/modules/auth/decorators/auth.decorator';
import {ServiceKind} from '#server/modules/service-config/enums/service-config.enums';
import {ServiceConfigService} from '#server/modules/service-config/service-config.service';
import {ServiceTestService} from '#server/modules/service-config/service-test.service';
import {UserRole} from '#server/modules/user/user.enums';

/* Local Dependencies */
import {ServiceConnectionInput} from './service-config.input.js';
import {OrchardServiceCheck, OrchardServiceStatus} from './service-config.model.js';

@Resolver()
export class ServiceConfigResolver {
	private readonly logger = new Logger(ServiceConfigResolver.name);

	constructor(
		private serviceConfigService: ServiceConfigService,
		private serviceTestService: ServiceTestService,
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
}
