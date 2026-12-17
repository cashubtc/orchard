/* Core Dependencies */
import {Module} from '@nestjs/common';

/* Application Dependencies */
import {MintMetricsModule} from '#server/modules/cashu/mintmetrics/mintmetrics.module';

/* Local Dependencies */
import {ServiceConfigService} from './service-config.service.js';

@Module({
	imports: [MintMetricsModule],
	providers: [ServiceConfigService],
	exports: [ServiceConfigService],
})
export class ServiceConfigModule {}
