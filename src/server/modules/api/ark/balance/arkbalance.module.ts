/* Core Dependencies */
import {Module} from '@nestjs/common';
/* Application Dependencies */
import {ErrorModule} from '#server/modules/error/error.module';
import {ArkModule} from '#server/modules/ark/ark/ark.module';
/* Local Dependencies */
import {ArkBalanceService} from './arkbalance.service.js';
import {ArkBalanceResolver} from './arkbalance.resolver.js';

@Module({
	imports: [ArkModule, ErrorModule],
	providers: [ArkBalanceService, ArkBalanceResolver],
})
export class ArkBalanceModule {}
