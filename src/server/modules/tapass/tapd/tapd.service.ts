/* Core Dependencies */
import {Injectable, Logger} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
/* Vendor Dependencies */
import type * as grpc from '@grpc/grpc-js';
/* Application Dependencies */
import {CredentialService} from '#server/modules/credential/credential.service';
import {tryCreateGrpcChannel} from '#server/modules/grpc/helpers/grpc.helpers';
/* Native Dependencies */
import {createTapdChannel, createTapdTaprootAssetsClient} from '#server/modules/tapass/tapd/factories/tapdclient.factory';

@Injectable()
export class TapdService {
	private readonly logger = new Logger(TapdService.name);

	constructor(
		private configService: ConfigService,
		private credentialService: CredentialService,
	) {}

	public initializeTaprootAssetsClient(): grpc.Client {
		const channel = tryCreateGrpcChannel(this.logger, () =>
			createTapdChannel(this.configService.get('taproot_assets'), this.credentialService),
		);
		if (!channel) return;

		try {
			const client = createTapdTaprootAssetsClient(channel, this.configService.get('server.assets_dir'));
			this.logger.log('TaprootAssets gRPC client initialized with TLS certificate authentication');
			return client;
		} catch (error) {
			this.logger.error(`Failed to initialize TaprootAssets gRPC client: ${error.message}`);
			throw error;
		}
	}
}
