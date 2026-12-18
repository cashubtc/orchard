/* Core Dependencies */
import {Module} from '@nestjs/common';
/* Application Dependencies */
import {FetchModule} from '#server/modules/fetch/fetch.module';
import {ServiceLifecycleModule} from '#server/modules/service-lifecycle/service-lifecycle.module';
/* Local Dependencies */
import {CoreService} from './core.service.js';

@Module({
	imports: [FetchModule, ServiceLifecycleModule],
	providers: [CoreService],
	exports: [CoreService],
})
export class CoreModule {}
