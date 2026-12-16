/* Core Dependencies */
import {Logger} from '@nestjs/common';
import {Query, Resolver} from '@nestjs/graphql';

/* Application Dependencies */
import {ServiceConfigService} from '#server/modules/service-config/service-config.service';

/* Local Dependencies */
import {OrchardServiceStatus} from './service-config.model.js';

@Resolver()
export class ServiceConfigResolver {
	private readonly logger = new Logger(ServiceConfigResolver.name);

	constructor(private serviceConfigService: ServiceConfigService) {}

	/** Service flags for navigation; any authenticated user. */
	@Query(() => [OrchardServiceStatus], {description: 'Get whether each service is on and who owns it'})
	service_status(): OrchardServiceStatus[] {
		this.logger.debug('GET { service_status }');
		return this.serviceConfigService.getStatus().map((state) => new OrchardServiceStatus(state));
	}
}
