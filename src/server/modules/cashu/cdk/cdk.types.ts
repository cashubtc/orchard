/* Application Dependencies */
import type {GrpcChannel} from '#server/modules/grpc/types/grpc.types';
/* Native Dependencies */
import {MintProofState} from '#server/modules/cashu/cashu.enums';

/** The mint RPC channel with how it authenticates, for the client log lines */
export type CdkGrpcChannel = GrpcChannel & {
	auth: string;
};

export type CdkMintProof = {
	created_time: number;
	keyset_id: string;
	unit: string;
	state: MintProofState;
	amounts: string;
};

export type CdkMintPromise = {
	created_time: number;
	keyset_id: string;
	unit: string;
	amounts: string;
};
