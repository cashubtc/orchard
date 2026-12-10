/* Native Dependencies */
import {btcCli, lndCli, lndCliJson, clnCli, clnCliJson} from './docker-cli';
import {containerBitcoind, containerForNode, isLnd, lndDirForNode} from '@e2e/helpers/config';
import type {ConfigInfo, LnNode} from '@e2e/types/config';

/** Mine `blocks` regtest blocks to a throwaway address. */
export function mine(config: ConfigInfo, blocks: number): void {
	const addr = btcCli(containerBitcoind(config), ['getnewaddress']);
	btcCli(containerBitcoind(config), ['generatetoaddress', String(blocks), addr]);
}

/** Return the current chain height. */
export function chainHeight(config: ConfigInfo): number {
	return parseInt(btcCli(containerBitcoind(config), ['getblockcount']), 10);
}

/** Pay a bolt11 invoice from the named LN node. */
export function payInvoice(config: ConfigInfo, node: LnNode, bolt11: string): void {
	const container = containerForNode(config, node);
	if (isLnd(config, node)) {
		lndCli(container, ['payinvoice', '--force', bolt11], lndDirForNode(config, node));
	} else {
		clnCli(container, ['pay', bolt11]);
	}
}

/** Create a bolt11 invoice on the named LN node, return the payment request string. */
export function newInvoice(config: ConfigInfo, node: LnNode, amountSat: number, memo = 'e2e'): string {
	const container = containerForNode(config, node);
	if (isLnd(config, node)) {
		const out = lndCli(container, ['addinvoice', '--amt', String(amountSat), '--memo', memo], lndDirForNode(config, node));
		return JSON.parse(out).payment_request as string;
	}
	// CLN takes msat and requires a unique label per invoice.
	const out = clnCli(container, ['invoice', String(amountSat * 1000), `e2e-${Date.now()}`, memo]);
	return JSON.parse(out).bolt11 as string;
}

/** Whether the named node has been paid the bolt11 invoice it issued. */
export function invoiceSettled(config: ConfigInfo, node: LnNode, bolt11: string): boolean {
	const container = containerForNode(config, node);
	if (isLnd(config, node)) {
		const lnddir = lndDirForNode(config, node);
		const {payment_hash} = lndCliJson<{payment_hash: string}>(container, ['decodepayreq', bolt11], lnddir);
		return lndCliJson<{state: string}>(container, ['lookupinvoice', payment_hash], lnddir).state === 'SETTLED';
	}
	const {invoices} = clnCliJson<{invoices: Array<{status: string}>}>(container, ['-k', 'listinvoices', `invstring=${bolt11}`]);
	return invoices[0]?.status === 'paid';
}

/** Pay `amountSat` to an amountless bolt12 offer from the named CLN node. */
export function payOffer(config: ConfigInfo, node: LnNode, offer: string, amountSat: number): void {
	if (isLnd(config, node)) throw new Error(`${node} on ${config.name} is lnd, which can't pay bolt12 offers`);
	const container = containerForNode(config, node);
	const {invoice} = clnCliJson<{invoice: string}>(container, ['-k', 'fetchinvoice', `offer=${offer}`, `amount_msat=${amountSat * 1000}`]);
	clnCli(container, ['pay', invoice]);
}

/** A fresh address in bitcoind's wallet. */
export function newAddress(config: ConfigInfo): string {
	return btcCli(containerBitcoind(config), ['getnewaddress']);
}

/** Send `amountSat` from bitcoind's wallet to `address`; returns the txid. */
export function sendToAddress(config: ConfigInfo, address: string, amountSat: number): string {
	return btcCli(containerBitcoind(config), ['sendtoaddress', address, (amountSat / 1e8).toFixed(8)]);
}

/** Sats bitcoind's wallet has received at `address` with at least `minconf` confirmations. */
export function receivedByAddress(config: ConfigInfo, address: string, minconf: number): number {
	const btc = btcCli(containerBitcoind(config), ['getreceivedbyaddress', address, String(minconf)]);
	return Math.round(parseFloat(btc) * 1e8);
}
