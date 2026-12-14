/* Shared Dependencies */
import {
	OrchardArkAddress,
	OrchardArkBalance,
	OrchardArkBoard,
	OrchardArkInfo,
	OrchardArkInvoice,
	OrchardArkLightningPayment,
	OrchardArkMovement,
	OrchardArkOnchainSend,
	OrchardArkVtxo,
} from '@shared/generated.types';

export type ArkInfoResponse = {
	ark_info: OrchardArkInfo;
};

export type ArkBalanceResponse = {
	ark_balance: OrchardArkBalance;
};

export type ArkMovementsResponse = {
	ark_movements: OrchardArkMovement[];
};

export type ArkVtxosResponse = {
	ark_vtxos: OrchardArkVtxo[];
};

export type ArkLightningInvoiceCreateResponse = {
	ark_lightning_invoice_create: OrchardArkInvoice;
};

export type ArkLightningPayResponse = {
	ark_lightning_pay: OrchardArkLightningPayment;
};

export type ArkBoardResponse = {
	ark_board: OrchardArkBoard;
};

export type ArkSendOnchainResponse = {
	ark_send_onchain: OrchardArkOnchainSend;
};

export type ArkOffboardAllResponse = {
	ark_offboard_all: OrchardArkOnchainSend;
};

export type ArkOnchainAddressCreateResponse = {
	ark_onchain_address_create: OrchardArkAddress;
};

/** The operator actions the dashboard offers, each opened in its own panel */
export type ArkAction = 'receive' | 'pay' | 'board' | 'send' | 'offboard';

/** What an action hands back once the wallet accepted it */
export type ArkActionResult = {
	action: ArkAction;
	/** The headline of the result, e.g. the invoice, txid or payment message */
	value: string;
};
