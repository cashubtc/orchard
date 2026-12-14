/* Core Dependencies */
import {Module} from '@nestjs/common';
/* Application Dependencies */
import {BarkModule} from '#server/modules/ark/bark/bark.module';
/* Local Dependencies */
import {ArkService} from './ark.service.js';

@Module({
	imports: [BarkModule],
	providers: [ArkService],
	exports: [ArkService],
})
export class ArkModule {}
