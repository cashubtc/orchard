/* Core Dependencies */
import {Module} from '@nestjs/common';
/* Application Dependencies */
import {CredentialModule} from '#server/modules/credential/credential.module';
import {ServiceLifecycleModule} from '#server/modules/service-lifecycle/service-lifecycle.module';
/* Local Dependencies */
import {ClnService} from './cln.service.js';

@Module({
	imports: [CredentialModule, ServiceLifecycleModule],
	providers: [ClnService],
	exports: [ClnService],
})
export class ClnModule {}
