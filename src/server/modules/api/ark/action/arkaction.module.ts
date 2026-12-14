/* Core Dependencies */
import {Module} from '@nestjs/common';
/* Application Dependencies */
import {ErrorModule} from '#server/modules/error/error.module';
import {ArkModule} from '#server/modules/ark/ark/ark.module';
/* Local Dependencies */
import {ArkActionService} from './arkaction.service.js';
import {ArkActionResolver} from './arkaction.resolver.js';

@Module({
	imports: [ArkModule, ErrorModule],
	providers: [ArkActionService, ArkActionResolver],
})
export class ArkActionModule {}
