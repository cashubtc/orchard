/* Application Dependencies */
import {MINT_INFO_FIELDS} from '@client/modules/mint/services/mint/mint.queries';

const ECASH_MINT_FIELDS = `
    id
    urls
    is_orchard
    created_at
    info {${MINT_INFO_FIELDS}
    }`;

const ECASH_OPERATION_FIELDS = `
    id
    mint_id
    type
    state
    method
    unit
    amount
    memo
    error
    request
    expiry
    fee
    fee_reserve
    payment_proof
    confirmations
    created_at
    updated_at`;

const ECASH_MINT_LOOKUP_FIELDS = `
    url
    latency_ms
    time_offset
    match
    mint_id
    info {${MINT_INFO_FIELDS}
    }`;

const ECASH_MINT_QUOTE_FIELDS = `
    id
    mint_id
    method
    unit
    request
    amount
    description
    expiry
    amount_paid
    received
    payments
    final
    latest
    deposits {
        txid
        amount
        confirmations
    }
    created_at
    updated_at`;

const ECASH_MELT_QUOTE_FIELDS = `
    quote_id
    amount
    expiry
    balance
    fees {
        fee_index
        estimated_blocks
        fee
        total
        sufficient
    }`;

const ECASH_SEED_FIELDS = `
    created_at
    backed_up_at`;

const ECASH_MINT_STATUS_FIELDS = `
    mint_id
    online
    latency_ms
    error
    checked_at`;

export const ECASH_MINTS_QUERY = `{
    ecash_mints {${ECASH_MINT_FIELDS}
    }
}`;

export const ECASH_BALANCES_QUERY = `{
    ecash_balances {
        mint_id
        unit
        balance
    }
}`;

export const ECASH_MINT_STATUS_QUERY = `
query EcashMintStatus($mint_id: ID) {
    ecash_mint_status(mint_id: $mint_id) {${ECASH_MINT_STATUS_FIELDS}
    }
}`;

export const ECASH_SEED_QUERY = `{
    ecash_seed {${ECASH_SEED_FIELDS}
    }
}`;

export const ECASH_OPERATIONS_DATA_QUERY = `
query EcashOperationsData(
    $units: [String!]
    $mint_ids: [ID!]
    $methods: [String!]
    $states: [WalletOperationState!]
    $types: [WalletOperationType!]
    $date_start: UnixTimestamp
    $date_end: UnixTimestamp
    $page: Int
    $page_size: Int
) {
    ecash_operations(
        units: $units
        mint_ids: $mint_ids
        methods: $methods
        states: $states
        types: $types
        date_start: $date_start
        date_end: $date_end
        page: $page
        page_size: $page_size
    ) {${ECASH_OPERATION_FIELDS}
    }
    ecash_operation_count(
        units: $units
        mint_ids: $mint_ids
        methods: $methods
        states: $states
        types: $types
        date_start: $date_start
        date_end: $date_end
    ) {
        count
    }
}`;

export const ECASH_ISSUE_MUTATION = `
mutation ecash_issue($unit: String!, $amount: Float!, $memo: String) {
    ecash_issue(unit: $unit, amount: $amount, memo: $memo) {${ECASH_OPERATION_FIELDS}
    }
}`;

export const ECASH_MINT_LOOKUP_QUERY = `
query ecash_mint_lookup($mint_url: String!) {
    ecash_mint_lookup(mint_url: $mint_url) {${ECASH_MINT_LOOKUP_FIELDS}
    }
}`;

export const ECASH_MINT_ADD_MUTATION = `
mutation ecash_mint_add($mint_url: String!) {
    ecash_mint_add(mint_url: $mint_url) {${ECASH_MINT_FIELDS}
    }
}`;

export const ECASH_MINT_REMOVE_MUTATION = `
mutation ecash_mint_remove($mint_id: ID!) {
    ecash_mint_remove(mint_id: $mint_id)
}`;

export const ECASH_MINT_REFRESH_MUTATION = `
mutation ecash_mint_refresh($mint_id: ID!) {
    ecash_mint_refresh(mint_id: $mint_id) {${ECASH_MINT_STATUS_FIELDS}
    }
}`;

export const ECASH_SEED_REVEAL_MUTATION = `
mutation ecash_seed_reveal($password: String!) {
    ecash_seed_reveal(password: $password)
}`;

export const ECASH_SEED_BACKUP_MUTATION = `
mutation ecash_seed_backup {
    ecash_seed_backup {${ECASH_SEED_FIELDS}
    }
}`;

export const ECASH_OPERATION_QUERY = `
query EcashOperation($id: ID!) {
    ecash_operation(id: $id) {${ECASH_OPERATION_FIELDS}
    }
}`;

export const ECASH_OPERATION_TOKEN_QUERY = `
query EcashOperationToken($id: ID!) {
    ecash_operation_token(id: $id)
}`;

export const ECASH_SEND_TOKEN_PREVIEW_QUERY = `
query EcashSendTokenPreview($mint_id: ID!, $unit: String!, $amount: Float, $max: Boolean) {
    ecash_send_token_preview(mint_id: $mint_id, unit: $unit, amount: $amount, max: $max) {
        amount
        fee
        total
        sufficient
        balance
    }
}`;

export const ECASH_SEND_TOKEN_MUTATION = `
mutation ecash_send_token($mint_id: ID!, $unit: String!, $amount: Float!, $memo: String) {
    ecash_send_token(mint_id: $mint_id, unit: $unit, amount: $amount, memo: $memo) {${ECASH_OPERATION_FIELDS}
    }
}`;

export const ECASH_SEND_CHECK_MUTATION = `
mutation ecash_send_check($id: ID!) {
    ecash_send_check(id: $id) {${ECASH_OPERATION_FIELDS}
    }
}`;

export const ECASH_SEND_RECLAIM_MUTATION = `
mutation ecash_send_reclaim($id: ID!) {
    ecash_send_reclaim(id: $id) {${ECASH_OPERATION_FIELDS}
    }
}`;

export const ECASH_MELT_QUOTE_NEW_MUTATION = `
mutation ecash_melt_quote_new($mint_id: ID!, $method: String!, $unit: String!, $request: String!, $amount: Float, $max: Boolean) {
    ecash_melt_quote_new(mint_id: $mint_id, method: $method, unit: $unit, request: $request, amount: $amount, max: $max) {${ECASH_MELT_QUOTE_FIELDS}
    }
}`;

export const ECASH_MELT_QUOTE_PAY_MUTATION = `
mutation ecash_melt_quote_pay($mint_id: ID!, $method: String!, $unit: String!, $quote_id: String!, $fee_index: Int) {
    ecash_melt_quote_pay(mint_id: $mint_id, method: $method, unit: $unit, quote_id: $quote_id, fee_index: $fee_index) {${ECASH_OPERATION_FIELDS}
    }
}`;

export const ECASH_RECEIVE_TOKEN_PREVIEW_QUERY = `
query EcashReceiveTokenPreview($token: String!) {
    ecash_receive_token_preview(token: $token) {
        amount
        fee
        unit
        memo
        claimed
        mint {${ECASH_MINT_LOOKUP_FIELDS}
        }
    }
}`;

export const ECASH_RECEIVE_TOKEN_MUTATION = `
mutation ecash_receive_token($token: String!, $add_mint: Boolean) {
    ecash_receive_token(token: $token, add_mint: $add_mint) {${ECASH_OPERATION_FIELDS}
    }
}`;

export const ECASH_MINT_QUOTE_NEW_MUTATION = `
mutation ecash_mint_quote_new($mint_id: ID!, $method: String!, $unit: String!, $amount: Float, $description: String) {
    ecash_mint_quote_new(mint_id: $mint_id, method: $method, unit: $unit, amount: $amount, description: $description) {${ECASH_MINT_QUOTE_FIELDS}
    }
}`;

export const ECASH_MINT_QUOTE_OPEN_MUTATION = `
mutation ecash_mint_quote_open($mint_id: ID!, $method: String!, $unit: String!) {
    ecash_mint_quote_open(mint_id: $mint_id, method: $method, unit: $unit) {${ECASH_MINT_QUOTE_FIELDS}
    }
}`;

export const ECASH_OPERATION_WATCH_SUBSCRIPTION = `
subscription EcashOperationWatch($id: ID!) {
    ecash_operation_watch(id: $id) {${ECASH_OPERATION_FIELDS}
    }
}`;

export const ECASH_MINT_QUOTE_WATCH_SUBSCRIPTION = `
subscription EcashMintQuoteWatch($id: ID!) {
    ecash_mint_quote_watch(id: $id) {${ECASH_MINT_QUOTE_FIELDS}
    }
}`;
