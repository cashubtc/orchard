/* Core Dependencies */
import {Module} from '@nestjs/common';

/* Application Dependencies */
import {ErrorModule} from '#server/modules/error/error.module';
import {EventLogModule} from '#server/modules/event/event.module';
import {ServiceConfigModule} from '#server/modules/service-config/service-config.module';

/* Local Dependencies */
import {ServiceConfigInterceptor} from './service-config.interceptor.js';
import {ServiceConfigResolver} from './service-config.resolver.js';
import {ApiServiceConfigService} from './service-config.service.js';

@Module({
	imports: [ErrorModule, EventLogModule, ServiceConfigModule],
	providers: [ServiceConfigResolver, ApiServiceConfigService, ServiceConfigInterceptor],
})
export class ApiServiceConfigModule {}
