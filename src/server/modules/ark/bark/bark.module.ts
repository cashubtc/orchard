/* Core Dependencies */
import {Module} from '@nestjs/common';
/* Application Dependencies */
import {FetchModule} from '#server/modules/fetch/fetch.module';
/* Local Dependencies */
import {BarkService} from './bark.service.js';

@Module({
	imports: [FetchModule],
	providers: [BarkService],
	exports: [BarkService],
})
export class BarkModule {}
