/* Core Dependencies */
import {Module} from '@nestjs/common';

/* Application Dependencies */
import {MintMetricsModule} from '#server/modules/cashu/mintmetrics/mintmetrics.module';
import {CredentialModule} from '#server/modules/credential/credential.module';
import {FetchModule} from '#server/modules/fetch/fetch.module';
import {PrometheusModule} from '#server/modules/prometheus/prometheus.module';
import {ServiceLifecycleModule} from '#server/modules/service-lifecycle/service-lifecycle.module';
import {SettingModule} from '#server/modules/setting/setting.module';

/* Native Dependencies */
import {ServiceKind} from '#server/modules/service-config/enums/service-config.enums';
import {SERVICE_CONFIG_APPLIED} from '#server/modules/service-config/constants/service-config.constants';

/* Local Dependencies */
import {ServiceConfigService} from './service-config.service.js';
import {ServiceConnectionService} from './service-connection.service.js';
import {ServiceTestService} from './service-test.service.js';

/** Apply every service's config while providers resolve, so it lands before any lifecycle hook. */
async function applyServiceConfigs(serviceConfigService: ServiceConfigService): Promise<boolean> {
	for (const service of Object.values(ServiceKind)) await serviceConfigService.apply(service);
	return true;
}

@Module({
	imports: [MintMetricsModule, CredentialModule, FetchModule, PrometheusModule, ServiceLifecycleModule, SettingModule],
	providers: [
		ServiceConfigService,
		ServiceConnectionService,
		ServiceTestService,
		{provide: SERVICE_CONFIG_APPLIED, useFactory: applyServiceConfigs, inject: [ServiceConfigService]},
	],
	exports: [ServiceConfigService, ServiceConnectionService, ServiceTestService],
})
export class ServiceConfigModule {}
