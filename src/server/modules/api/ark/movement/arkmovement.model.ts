/* Core Dependencies */
import {Field, Float, Int, ObjectType} from '@nestjs/graphql';
/* Application Dependencies */
import {UnixTimestamp} from '#server/modules/graphql/scalars/unixtimestamp.scalar';
import type {ArkMovement, ArkMovementDestination, ArkVtxo} from '#server/modules/ark/ark/ark.types';

/** ISO 8601 to unix seconds */
const toUnix = (iso: string | null | undefined): number | null => (iso ? Math.floor(new Date(iso).getTime() / 1000) : null);

@ObjectType({description: 'Where a movement sent funds to or received them on'})
export class OrchardArkMovementDestination {
	@Field(() => String, {description: 'Payment method type, e.g. ark, bitcoin, invoice, lightning-address'})
	type: string;

	@Field(() => String, {description: 'Payment method value, e.g. the address or invoice'})
	value: string;

	@Field(() => Float, {description: 'Amount, in sats'})
	amount_sat: number;

	constructor(destination: ArkMovementDestination) {
		this.type = destination.destination.type;
		this.value = destination.destination.value;
		this.amount_sat = destination.amount_sat;
	}
}

@ObjectType({description: 'A change to the Ark wallet: a payment, board, offboard, refresh or exit'})
export class OrchardArkMovement {
	@Field(() => Int, {description: 'Movement id'})
	id: number;

	@Field(() => String, {description: 'pending, successful, failed or canceled'})
	status: string;

	@Field(() => String, {description: 'Subsystem that created the movement, e.g. bark.lightning_receive'})
	subsystem: string;

	@Field(() => String, {description: 'Kind within the subsystem, e.g. receive, send, board'})
	kind: string;

	@Field(() => Float, {description: 'Intended change to the off-chain balance, in sats'})
	intended_balance_sat: number;

	@Field(() => Float, {description: 'Actual change to the off-chain balance, in sats'})
	effective_balance_sat: number;

	@Field(() => Float, {description: 'Off-chain fee paid, in sats'})
	offchain_fee_sat: number;

	@Field(() => [OrchardArkMovementDestination], {description: 'Destinations funds were sent to'})
	sent_to: OrchardArkMovementDestination[];

	@Field(() => [OrchardArkMovementDestination], {description: 'Destinations funds were received on'})
	received_on: OrchardArkMovementDestination[];

	@Field(() => Int, {description: 'Number of VTXOs spent'})
	input_vtxo_count: number;

	@Field(() => Int, {description: 'Number of VTXOs created'})
	output_vtxo_count: number;

	@Field(() => UnixTimestamp, {description: 'When the movement was created'})
	created_at: number;

	@Field(() => UnixTimestamp, {nullable: true, description: 'When the movement completed'})
	completed_at: number | null;

	constructor(movement: ArkMovement) {
		this.id = movement.id;
		this.status = movement.status;
		this.subsystem = movement.subsystem.name;
		this.kind = movement.subsystem.kind;
		this.intended_balance_sat = movement.intended_balance_sat;
		this.effective_balance_sat = movement.effective_balance_sat;
		this.offchain_fee_sat = movement.offchain_fee_sat;
		this.sent_to = movement.sent_to.map((d) => new OrchardArkMovementDestination(d));
		this.received_on = movement.received_on.map((d) => new OrchardArkMovementDestination(d));
		this.input_vtxo_count = movement.input_vtxos.length;
		this.output_vtxo_count = movement.output_vtxos.length;
		this.created_at = toUnix(movement.time.created_at) ?? 0;
		this.completed_at = toUnix(movement.time.completed_at);
	}
}

@ObjectType({description: 'A virtual transaction output held by the Ark wallet'})
export class OrchardArkVtxo {
	@Field(() => String, {description: 'VTXO id (outpoint)'})
	id: string;

	@Field(() => Float, {description: 'Amount, in sats'})
	amount_sat: number;

	@Field(() => Int, {description: 'Block height at which the VTXO expires'})
	expiry_height: number;

	@Field(() => Int, {nullable: true, description: 'Number of transactions a unilateral exit would broadcast'})
	exit_depth: number | null;

	@Field(() => String, {description: 'Wallet state, e.g. spendable, spent, locked'})
	state: string;

	@Field(() => String, {description: 'Spending policy of the VTXO'})
	policy_type: string;

	constructor(vtxo: ArkVtxo) {
		this.id = vtxo.id;
		this.amount_sat = vtxo.amount_sat;
		this.expiry_height = vtxo.expiry_height;
		this.exit_depth = vtxo.exit_depth ?? null;
		this.state = vtxo.state?.type ?? 'unknown';
		this.policy_type = vtxo.policy_type;
	}
}
