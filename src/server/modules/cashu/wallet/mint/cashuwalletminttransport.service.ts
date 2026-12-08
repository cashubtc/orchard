/* Core Dependencies */
import {Injectable, type OnModuleInit} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
/* Vendor Dependencies */
import {DateTime} from 'luxon';
import {
	HttpResponseError,
	JSONInt,
	MintOperationError,
	NetworkError,
	RateLimitError,
	injectWebSocketImpl,
	type RequestFn,
	type RequestOptions,
} from '@cashu/cashu-ts';
/* Application Dependencies */
import {FetchService} from '#server/modules/fetch/fetch.service';
import {assertPublicDestination} from '#server/modules/fetch/network-guard';
/* Native Dependencies */
import {CashuWalletMintRedirectError} from '#server/modules/cashu/wallet/classes/cashu-wallet-mint-redirect-error.class';
import {CashuWalletUnsentError} from '#server/modules/cashu/wallet/classes/cashu-wallet-unsent-error.class';
import {CashuWalletRequestPacer} from '#server/modules/cashu/wallet/classes/cashu-wallet-request-pacer.class';
import {createCashuWalletSocket} from '#server/modules/cashu/wallet/factories/cashuwalletsocket.factory';
import {CASHU_WALLET_MINT_MAX_BYTES} from '#server/modules/cashu/wallet/constants/cashuwallet.constants';

const MINT_TIMEOUT_MS = 10_000;
// A melt can wait on the payment itself when the mint doesn't answer async; matched on the path, as a mint URL may carry a prefix
const MELT_TIMEOUT_MS = 60_000;
const MELT_PATH = /\/v1\/melt\/[^/]+$/;
const MINT_BURST = 20;
const MINT_REQUESTS_PER_MINUTE = 20;
const MINT_PACING_WAIT_MS = 15_000;
const MINT_RATE_LIMIT_PAUSE_MS = 60_000;

@Injectable()
export class CashuWalletMintTransportService implements OnModuleInit {
	/** cashu-ts transport for the Orchard mint over MINT_API */
	public readonly request: RequestFn = (options) => this.requestMint(options);

	private readonly pacer = new CashuWalletRequestPacer(MINT_BURST, MINT_REQUESTS_PER_MINUTE, MINT_PACING_WAIT_MS);
	/** Mint hosts whose websockets may reach local addresses: the Orchard mint's and admins' mints' */
	private readonly local_socket_hosts = new Set<string>();

	constructor(
		private configService: ConfigService,
		private fetchService: FetchService,
	) {}

	/** cashu-ts opens mint websockets itself; give it one that takes the same route as requests */
	onModuleInit(): void {
		if (process.env.SCHEMA_ONLY) return;
		injectWebSocketImpl(createCashuWalletSocket(this.fetchService, (url) => this.local_socket_hosts.has(new URL(url).host)));
	}

	/* *******************************************************
		Address
	******************************************************** */

	/** Let websockets to a mint's host reach local addresses, as its requests may */
	public allowLocalSocket(mint_url: string): void {
		this.local_socket_hosts.add(new URL(mint_url).host);
	}

	/** Why a mint URL can't be reached: an onion mint without the Tor proxy, or a local address unless local addresses are allowed; null when it can */
	public async refuseMintUrl(mint_url: string, allow_local: boolean): Promise<string | null> {
		const host = new URL(mint_url).hostname.replace(/^\[|\]$/g, '');
		const via_tor = !!this.configService.get<string>('server.proxy');
		if (host.endsWith('.onion')) return via_tor ? null : 'Onion mints need a Tor proxy; set TOR_PROXY_SERVER';
		if (allow_local) return null;
		try {
			return (await assertPublicDestination(mint_url, via_tor)) ? null : `Could not resolve mint host ${host}`;
		} catch (error) {
			return `${error?.message ?? error}; only an admin can add mints on local addresses`;
		}
	}

	/* *******************************************************
		Transport
	******************************************************** */

	/** cashu-ts transport for user-added mints, re-checking the address on every request; local addresses only when allowed */
	public guardedRequest(allow_local: boolean): RequestFn {
		return (options) => this.requestAddedMint(options, allow_local);
	}

	/** Refuses an address that can't be reached before anything is sent, keeping the cashu-ts error contract */
	private async requestAddedMint<T>(options: RequestOptions, allow_local: boolean): Promise<T> {
		const refusal = await this.refuseMintUrl(options.endpoint, allow_local);
		if (refusal) throw new CashuWalletUnsentError(`${options.endpoint}: ${refusal}`);
		return this.requestMint<T>(options, !allow_local);
	}

	/** cashu-ts RequestFn over FetchService (Tor proxy, timeout, size cap, no redirects), paced per mint host; `public_only` dials only public addresses */
	private async requestMint<T>(
		{endpoint, requestBody, headers, method, requestTimeout, signal}: RequestOptions,
		public_only = false,
	): Promise<T> {
		const url = new URL(endpoint);
		if (!(await this.pacer.acquire(url.host))) throw new CashuWalletUnsentError(`${endpoint}: too many requests; try again shortly`);
		const timeout_ms = requestTimeout ?? (MELT_PATH.test(url.pathname) ? MELT_TIMEOUT_MS : MINT_TIMEOUT_MS);
		const timeout = AbortSignal.timeout(timeout_ms);
		const toNetworkError = (error: any): never => {
			const reason = timeout.aborted ? `timed out after ${timeout_ms}ms` : (error?.code ?? error?.message ?? error);
			throw new NetworkError(`${endpoint}: ${reason}`, {cause: error});
		};
		const response = await this.fetchService
			.fetchWithProxy(
				endpoint,
				{
					method: method ?? (requestBody ? 'POST' : 'GET'),
					headers: {Accept: 'application/json', ...(requestBody && {'Content-Type': 'application/json'}), ...headers},
					body: requestBody ? JSONInt.stringify(requestBody) : undefined,
					redirect: 'manual',
					signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
					size: CASHU_WALLET_MINT_MAX_BYTES,
				},
				public_only,
			)
			.catch(toNetworkError);
		if (response.status >= 300 && response.status < 400) {
			const location = response.headers.get('location');
			throw new CashuWalletMintRedirectError(endpoint, location ? new URL(location, endpoint).href : null);
		}
		const text = await response.text().catch(toNetworkError);
		if (response.status === 429) {
			const retry_after_ms = this.parseRetryAfter(response.headers.get('Retry-After'));
			this.pacer.pause(url.host, retry_after_ms ?? MINT_RATE_LIMIT_PAUSE_MS);
			throw new RateLimitError('429 Too Many Requests', retry_after_ms);
		}
		const body = this.parseBody(text);
		if (response.ok && body) return body as T;
		if (response.status === 400 && typeof body?.code === 'number' && typeof body?.detail === 'string') {
			throw new MintOperationError(body.code, body.detail);
		}
		throw new HttpResponseError(body?.error ?? body?.detail ?? 'HTTP request failed', response.status);
	}

	/** Parse a mint response body with cashu-ts JSONInt, null when it isn't JSON */
	private parseBody(text: string): any {
		try {
			return JSONInt.parse(text);
		} catch {
			return null;
		}
	}

	/** Retry-After header (seconds or HTTP date) in milliseconds */
	private parseRetryAfter(header: string | null): number | undefined {
		if (!header) return undefined;
		const seconds = Number(header);
		if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
		const date = DateTime.fromHTTP(header);
		return date.isValid ? Math.max(0, date.diffNow().toMillis()) : undefined;
	}
}
