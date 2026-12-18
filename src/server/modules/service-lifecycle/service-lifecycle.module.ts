/* Core Dependencies */
import {Module} from '@nestjs/common';
/* Local Dependencies */
import {ServiceLifecycleService} from './service-lifecycle.service.js';

@Module({
	providers: [ServiceLifecycleService],
	exports: [ServiceLifecycleService],
})
export class ServiceLifecycleModule {}
