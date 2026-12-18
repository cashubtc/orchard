/* Core Dependencies */
import {Module} from '@nestjs/common';

/* Application Dependencies */
import {MintMetricsModule} from '#server/modules/cashu/mintmetrics/mintmetrics.module';

/* Native Dependencies */
import {ServiceKind} from '#server/modules/service-config/enums/service-config.enums';
import {SERVICE_CONFIG_APPLIED} from '#server/modules/service-config/constants/service-config.constants';

/* Local Dependencies */
import {ServiceConfigService} from './service-config.service.js';

/** Apply every service's config while providers resolve, so it lands before any lifecycle hook. */
async function applyServiceConfigs(serviceConfigService: ServiceConfigService): Promise<boolean> {
	for (const service of Object.values(ServiceKind)) await serviceConfigService.apply(service);
	return true;
}

@Module({
	imports: [MintMetricsModule],
	providers: [ServiceConfigService, {provide: SERVICE_CONFIG_APPLIED, useFactory: applyServiceConfigs, inject: [ServiceConfigService]}],
	exports: [ServiceConfigService],
})
export class ServiceConfigModule {}
