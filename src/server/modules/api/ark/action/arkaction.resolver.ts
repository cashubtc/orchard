/* Core Dependencies */
import {Logger} from '@nestjs/common';
import {Resolver, Args, Mutation} from '@nestjs/graphql';
/* Application Dependencies */
import {Roles} from '#server/modules/auth/decorators/auth.decorator';
import {UserRole} from '#server/modules/user/user.enums';
/* Local Dependencies */
import {ArkActionService} from './arkaction.service.js';
import {
	OrchardArkAddress,
	OrchardArkBoard,
	OrchardArkInvoice,
	OrchardArkLightningPayment,
	OrchardArkOnchainSend,
} from './arkaction.model.js';
import {
	ArkBoardInput,
	ArkLightningInvoiceInput,
	ArkLightningPayInput,
	ArkOffboardAllInput,
	ArkSendOnchainInput,
} from './arkaction.input.js';

/** Actions that move the Ark wallet's funds. Admin only: the wallet holds the mint's reserve. */
@Resolver()
export class ArkActionResolver {
	private readonly logger = new Logger(ArkActionResolver.name);

	constructor(private arkActionService: ArkActionService) {}

	@Roles(UserRole.ADMIN)
	@Mutation(() => OrchardArkInvoice, {description: 'Create a Lightning invoice paid into the Ark wallet'})
	async ark_lightning_invoice_create(@Args('ark_lightning_invoice') input: ArkLightningInvoiceInput): Promise<OrchardArkInvoice> {
		const tag = 'MUTATION { ark_lightning_invoice_create }';
		this.logger.debug(tag);
		return await this.arkActionService.createLightningInvoice(tag, input);
	}

	@Roles(UserRole.ADMIN)
	@Mutation(() => OrchardArkLightningPayment, {description: 'Pay a Lightning destination from the Ark wallet'})
	async ark_lightning_pay(@Args('ark_lightning_pay') input: ArkLightningPayInput): Promise<OrchardArkLightningPayment> {
		const tag = 'MUTATION { ark_lightning_pay }';
		this.logger.debug(tag);
		return await this.arkActionService.payLightning(tag, input);
	}

	@Roles(UserRole.ADMIN)
	@Mutation(() => OrchardArkBoard, {description: 'Board on-chain funds of the Ark wallet into Ark'})
	async ark_board(@Args('ark_board') input: ArkBoardInput): Promise<OrchardArkBoard> {
		const tag = 'MUTATION { ark_board }';
		this.logger.debug(tag);
		return await this.arkActionService.board(tag, input);
	}

	@Roles(UserRole.ADMIN)
	@Mutation(() => OrchardArkOnchainSend, {description: 'Send an amount on-chain out of the Ark balance'})
	async ark_send_onchain(@Args('ark_send_onchain') input: ArkSendOnchainInput): Promise<OrchardArkOnchainSend> {
		const tag = 'MUTATION { ark_send_onchain }';
		this.logger.debug(tag);
		return await this.arkActionService.sendOnchain(tag, input);
	}

	@Roles(UserRole.ADMIN)
	@Mutation(() => OrchardArkOnchainSend, {description: 'Offboard every VTXO of the Ark wallet'})
	async ark_offboard_all(@Args('ark_offboard_all') input: ArkOffboardAllInput): Promise<OrchardArkOnchainSend> {
		const tag = 'MUTATION { ark_offboard_all }';
		this.logger.debug(tag);
		return await this.arkActionService.offboardAll(tag, input);
	}

	@Roles(UserRole.ADMIN)
	@Mutation(() => OrchardArkAddress, {description: 'Get a new on-chain address of the Ark wallet, to fund a board'})
	async ark_onchain_address_create(): Promise<OrchardArkAddress> {
		const tag = 'MUTATION { ark_onchain_address_create }';
		this.logger.debug(tag);
		return await this.arkActionService.getOnchainAddress(tag);
	}
}
