/* Core Dependencies */
import {Module} from '@nestjs/common';
/* Application Dependencies */
import {CredentialModule} from '#server/modules/credential/credential.module';
import {NutshellModule} from '#server/modules/cashu/nutshell/nutshell.module';
import {CdkModule} from '#server/modules/cashu/cdk/cdk.module';
import {ServiceLifecycleModule} from '#server/modules/service-lifecycle/service-lifecycle.module';
/* Local Dependencies */
import {CashuMintDatabaseService} from './cashumintdb.service.js';

@Module({
	imports: [CredentialModule, NutshellModule, CdkModule, ServiceLifecycleModule],
	providers: [CashuMintDatabaseService],
	exports: [CashuMintDatabaseService],
})
export class CashuMintDatabaseModule {}
