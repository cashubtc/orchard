/* Core Dependencies */
import {Module} from '@nestjs/common';
/* Application Dependencies */
import {ErrorModule} from '#server/modules/error/error.module';
import {ArkModule} from '#server/modules/ark/ark/ark.module';
/* Local Dependencies */
import {ArkInfoService} from './arkinfo.service.js';
import {ArkInfoResolver} from './arkinfo.resolver.js';

@Module({
	imports: [ArkModule, ErrorModule],
	providers: [ArkInfoService, ArkInfoResolver],
})
export class ArkInfoModule {}
