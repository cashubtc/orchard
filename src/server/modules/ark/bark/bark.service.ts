/* Core Dependencies */
import {Injectable, Logger} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
import {readFileSync} from 'fs';
/* Application Dependencies */
import {FetchService} from '#server/modules/fetch/fetch.service';
import {OrchardErrorCode} from '#server/modules/error/error.types';

const REQUEST_TIMEOUT_MS = 30_000;

/** Error carrying an Orchard code plus the backend's own diagnostic, as ErrorService expects */
export type BarkRequestError = {code: OrchardErrorCode; details: string};

/**
 * Client for the barkd REST API.
 *
 * The API may be served by barkd itself or by a process embedding it, such as the
 * cdk-payment-processors bark crate (BARK_REST_ENABLED), which exposes the mint's own wallet.
 */
@Injectable()
export class BarkService {
	private readonly logger = new Logger(BarkService.name);

	private base_url: string | null = null;
	private token: string | null = null;

	constructor(
		private configService: ConfigService,
		private fetchService: FetchService,
	) {}

	/**
	 * Read ARK_API and the bearer token (ARK_TOKEN, or the file named by ARK_TOKEN_FILE)
	 * @throws BarkRequestError when the token file cannot be read
	 */
	public initialize(): void {
		const api = this.configService.get<string>('ark.api');
		this.base_url = api ? api.replace(/\/+$/, '') : null;
		this.token = this.readToken();
	}

	/**
	 * Perform a request against barkd and decode its JSON body
	 * @param {string} method - HTTP method
	 * @param {string} path - Path below /api/v1, e.g. `/wallet/balance`
	 * @param {unknown} body - Optional JSON body
	 * @returns {Promise<T>} Decoded response
	 */
	public async request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
		if (!this.base_url) throw this.error(OrchardErrorCode.ArkRpcConnectionError, 'ARK_API is not configured');
		const url = `${this.base_url}/api/v1${path}`;
		const headers: Record<string, string> = {Accept: 'application/json'};
		if (this.token) headers.Authorization = `Bearer ${this.token}`;
		if (body !== undefined) headers['Content-Type'] = 'application/json';

		let response;
		try {
			response = await this.fetchService.fetchWithProxy(url, {
				method,
				headers,
				body: body === undefined ? undefined : JSON.stringify(body),
				signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
			});
		} catch (error) {
			// The address stays in the server log; clients only learn that barkd is unreachable.
			this.logger.warn(`barkd at ${this.base_url} unreachable (${method} ${path}): ${error?.message ?? error}`);
			throw this.error(OrchardErrorCode.ArkRpcConnectionError, 'barkd is unreachable');
		}

		const text = await response.text();
		if (response.status === 401 || response.status === 403) {
			throw this.error(OrchardErrorCode.ArkAuthError, 'barkd rejected the bearer token; check ARK_TOKEN or ARK_TOKEN_FILE');
		}
		if (!response.ok) {
			throw this.error(
				OrchardErrorCode.ArkRpcActionError,
				this.extractMessage(text) ?? `barkd ${method} ${path}: HTTP ${response.status}`,
			);
		}
		try {
			return (text ? JSON.parse(text) : null) as T;
		} catch {
			throw this.error(OrchardErrorCode.ArkRpcActionError, `barkd ${method} ${path}: invalid JSON response`);
		}
	}

	/** Load the token from config or file; an unreadable file is a startup-visible error */
	private readToken(): string | null {
		const token = this.configService.get<string>('ark.token');
		if (token) return token.trim();
		const token_file = this.configService.get<string>('ark.token_file');
		if (!token_file) return null;
		try {
			return readFileSync(token_file, 'utf8').trim();
		} catch (error) {
			this.logger.error(`ARK_TOKEN_FILE ${token_file} could not be read: ${error?.message}`);
			return null;
		}
	}

	/** barkd errors are JSON `{message}`; fall back to the raw body */
	private extractMessage(text: string): string | null {
		if (!text) return null;
		try {
			const parsed = JSON.parse(text);
			return typeof parsed?.message === 'string' ? parsed.message : text;
		} catch {
			return text;
		}
	}

	private error(code: OrchardErrorCode, details: string): BarkRequestError {
		return {code, details};
	}
}
