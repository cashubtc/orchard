/* Core Dependencies */
import {Injectable, Logger} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
/* Vendor Dependencies */
import type * as grpc from '@grpc/grpc-js';
/* Application Dependencies */
import {CredentialService} from '#server/modules/credential/credential.service';
import {tryCreateGrpcChannel} from '#server/modules/grpc/helpers/grpc.helpers';
import type {GrpcChannel} from '#server/modules/grpc/types/grpc.types';
/* Native Dependencies */
import type {LightningChannelBalance, LightningRequest} from '#server/modules/lightning/lightning/lightning.types';
import {
	createLndChannel,
	createLndLightningClient,
	createLndWalletKitClient,
} from '#server/modules/lightning/lnd/factories/lndclient.factory';
/* Local Dependencies */
import {mapRequestType, mapRequestDescription, mapRequestExpiry} from './lnd.helpers.js';

@Injectable()
export class LndService {
	private readonly logger = new Logger(LndService.name);

	constructor(
		private configService: ConfigService,
		private credentialService: CredentialService,
	) {}

	/** Builds one lnd service client on a fresh channel; a proto or constructor failure is logged and rethrown */
	private initializeGrpcClient(client_class: string, create: (channel: GrpcChannel, assets_dir: string) => grpc.Client): grpc.Client {
		const channel = tryCreateGrpcChannel(this.logger, () =>
			createLndChannel(this.configService.get('lightning'), this.credentialService),
		);
		if (!channel) return;

		try {
			const client = create(channel, this.configService.get('server.assets_dir'));
			this.logger.log(`${client_class} gRPC client initialized with TLS certificate authentication`);
			return client;
		} catch (error) {
			this.logger.error(`Failed to initialize ${client_class} gRPC client: ${error.message}`);
			throw error;
		}
	}

	public initializeLightningClient(): grpc.Client {
		return this.initializeGrpcClient('Lightning', createLndLightningClient);
	}

	public initializeWalletKitClient(): grpc.Client {
		return this.initializeGrpcClient('WalletKit', createLndWalletKitClient);
	}

	public mapLndRequest(request: any): LightningRequest {
		return {
			type: mapRequestType(),
			valid: true,
			destination: request?.destination || null,
			expiry: mapRequestExpiry(request),
			description: mapRequestDescription(request?.description),
			offer_quantity_max: null,
		};
	}

	public mapLndChannelBalance(response: any): LightningChannelBalance {
		return {
			balance: response.balance,
			pending_open_balance: response.pending_open_balance,
			local_balance: response.local_balance?.msat ?? '0',
			remote_balance: response.remote_balance?.msat ?? '0',
			unsettled_local_balance: response.unsettled_local_balance?.msat ?? '0',
			unsettled_remote_balance: response.unsettled_remote_balance?.msat ?? '0',
			pending_open_local_balance: response.pending_open_local_balance?.msat ?? '0',
			pending_open_remote_balance: response.pending_open_remote_balance?.msat ?? '0',
			custom_channel_data: response.custom_channel_data,
		};
	}
}
