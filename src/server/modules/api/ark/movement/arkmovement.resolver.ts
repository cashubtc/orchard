/* Core Dependencies */
import {Logger} from '@nestjs/common';
import {Resolver, Query, Args} from '@nestjs/graphql';
/* Local Dependencies */
import {ArkMovementService} from './arkmovement.service.js';
import {OrchardArkMovement, OrchardArkVtxo} from './arkmovement.model.js';

@Resolver()
export class ArkMovementResolver {
	private readonly logger = new Logger(ArkMovementResolver.name);

	constructor(private arkMovementService: ArkMovementService) {}

	@Query(() => [OrchardArkMovement], {description: 'List movements of the Ark wallet, newest first'})
	async ark_movements(
		@Args('include_refresh', {type: () => Boolean, nullable: true, defaultValue: true, description: 'Include VTXO refreshes'})
		include_refresh: boolean,
	): Promise<OrchardArkMovement[]> {
		const tag = 'GET { ark_movements }';
		this.logger.debug(tag);
		return await this.arkMovementService.getArkMovements(tag, include_refresh);
	}

	@Query(() => [OrchardArkVtxo], {description: 'List VTXOs of the Ark wallet, soonest expiry first'})
	async ark_vtxos(
		@Args('all', {type: () => Boolean, nullable: true, defaultValue: false, description: 'Include spent VTXOs'}) all: boolean,
	): Promise<OrchardArkVtxo[]> {
		const tag = 'GET { ark_vtxos }';
		this.logger.debug(tag);
		return await this.arkMovementService.getArkVtxos(tag, all);
	}
}
