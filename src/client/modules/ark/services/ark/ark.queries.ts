export const ARK_INFO_QUERY = `{
    ark_info {
        network
        server_pubkey
        round_interval
        vtxo_expiry_delta
        vtxo_exit_delta
        min_board_amount_sat
        required_board_confirmations
    }
}`;

export const ARK_BALANCE_QUERY = `{
    ark_balance {
        spendable_sat
        pending_lightning_send_sat
        claimable_lightning_receive_sat
        pending_in_round_sat
        pending_board_sat
        pending_exit_sat
        onchain_total_sat
        onchain_confirmed_sat
    }
}`;

export const ARK_MOVEMENTS_QUERY = `
query ark_movements($include_refresh: Boolean) {
    ark_movements(include_refresh: $include_refresh) {
        id
        status
        subsystem
        kind
        intended_balance_sat
        effective_balance_sat
        offchain_fee_sat
        sent_to {
            type
            value
            amount_sat
        }
        received_on {
            type
            value
            amount_sat
        }
        input_vtxo_count
        output_vtxo_count
        created_at
        completed_at
    }
}`;

export const ARK_VTXOS_QUERY = `
query ark_vtxos($all: Boolean) {
    ark_vtxos(all: $all) {
        id
        amount_sat
        expiry_height
        exit_depth
        state
        policy_type
    }
}`;

export const ARK_LIGHTNING_INVOICE_CREATE_MUTATION = `
mutation ark_lightning_invoice_create($ark_lightning_invoice: ArkLightningInvoiceInput!) {
    ark_lightning_invoice_create(ark_lightning_invoice: $ark_lightning_invoice) {
        invoice
    }
}`;

export const ARK_LIGHTNING_PAY_MUTATION = `
mutation ark_lightning_pay($ark_lightning_pay: ArkLightningPayInput!) {
    ark_lightning_pay(ark_lightning_pay: $ark_lightning_pay) {
        message
        payment_hash
    }
}`;

export const ARK_BOARD_MUTATION = `
mutation ark_board($ark_board: ArkBoardInput!) {
    ark_board(ark_board: $ark_board) {
        amount_sat
        movement_id
        funding_txid
    }
}`;

export const ARK_SEND_ONCHAIN_MUTATION = `
mutation ark_send_onchain($ark_send_onchain: ArkSendOnchainInput!) {
    ark_send_onchain(ark_send_onchain: $ark_send_onchain) {
        txid
    }
}`;

export const ARK_OFFBOARD_ALL_MUTATION = `
mutation ark_offboard_all($ark_offboard_all: ArkOffboardAllInput!) {
    ark_offboard_all(ark_offboard_all: $ark_offboard_all) {
        txid
    }
}`;

export const ARK_ONCHAIN_ADDRESS_CREATE_MUTATION = `
mutation ark_onchain_address_create {
    ark_onchain_address_create {
        address
    }
}`;
