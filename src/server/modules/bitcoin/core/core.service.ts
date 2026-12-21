/* Core Dependencies */
import {Injectable} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
/* Application Dependencies */
import {FetchService} from '#server/modules/fetch/fetch.service';
import {ServiceKind} from '#server/modules/service-config/enums/service-config.enums';
import {ServiceLifecycleService} from '#server/modules/service-lifecycle/service-lifecycle.service';
import {ServiceLifecycleOrder} from '#server/modules/service-lifecycle/enums/service-lifecycle.enums';
/* Native Dependencies */
import type {BitcoinRpcOptions} from '#server/modules/bitcoin/rpc/btcrpc.types';
import {createCoreRpcTarget} from '#server/modules/bitcoin/core/factories/corerpc.factory';
import {makeCoreRpcRequest} from '#server/modules/bitcoin/core/helpers/core.helpers';
import type {CoreRpcTarget} from '#server/modules/bitcoin/core/types/core.types';

@Injectable()
export class CoreService {
	private rpc_target: CoreRpcTarget;

	constructor(
		private configService: ConfigService,
		private fetchService: FetchService,
		serviceLifecycleService: ServiceLifecycleService,
	) {
		serviceLifecycleService.register(ServiceKind.bitcoin, {
			name: CoreService.name,
			order: ServiceLifecycleOrder.backend,
			stop: () => this.clearRpc(),
		});
	}

	/** Build the node URL and auth header from config */
	public initializeRpc(): void {
		this.rpc_target = createCoreRpcTarget(this.configService.get('bitcoin'));
	}

	/** Forget the node URL and auth header; BitcoinRpcService rebuilds them on start */
	private clearRpc(): void {
		this.rpc_target = undefined;
	}

	/** A JSON-RPC call to the node, failing as its options ask */
	public async makeRpcRequest(method: string, params: any, options: BitcoinRpcOptions = {}): Promise<any> {
		return makeCoreRpcRequest(this.fetchService, this.rpc_target, method, params, options);
	}
}
