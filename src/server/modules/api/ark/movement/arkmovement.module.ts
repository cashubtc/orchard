/* Core Dependencies */
import {Module} from '@nestjs/common';
/* Application Dependencies */
import {ErrorModule} from '#server/modules/error/error.module';
import {ArkModule} from '#server/modules/ark/ark/ark.module';
/* Local Dependencies */
import {ArkMovementService} from './arkmovement.service.js';
import {ArkMovementResolver} from './arkmovement.resolver.js';

@Module({
	imports: [ArkModule, ErrorModule],
	providers: [ArkMovementService, ArkMovementResolver],
})
export class ArkMovementModule {}
