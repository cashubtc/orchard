/* Core Dependencies */
import {Injectable, Logger, type OnModuleDestroy} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
import {Agent as HttpAgent} from 'http';
import {Agent as HttpsAgent} from 'https';
import type {Readable} from 'stream';
/* Vendor Dependencies */
import fetch, {Response, type RequestInit} from 'node-fetch';
import {SocksProxyAgent} from 'socks-proxy-agent';
/* Local Dependencies */
import {assertPublicDestination, isLocalAddress, lookupPublic} from './network-guard.js';

const PUBLIC_REDIRECTS_MAX = 3;

@Injectable()
export class FetchService implements OnModuleDestroy {
	private readonly logger = new Logger(FetchService.name);
	/** Direct connections that check the address they actually dial is public */
	private readonly public_http = new HttpAgent({lookup: lookupPublic});
	private readonly public_https = new HttpsAgent({lookup: lookupPublic});

	private agent: SocksProxyAgent | null = null;

	constructor(private configService: ConfigService) {
		const server_proxy = this.configService.get('server.proxy');
		if (!server_proxy) return;
		/* socks5: and socks4: resolve hostnames locally, outside Tor; their remote-resolving forms don't */
		const proxy = server_proxy.replace(/^socks5:/i, 'socks5h:').replace(/^socks4:/i, 'socks4a:');
		if (proxy !== server_proxy) this.logger.warn(`TOR_PROXY_SERVER resolves DNS outside Tor; using ${proxy}`);
		this.logger.log(`Using tor proxy for external requests: ${proxy}`);
		this.agent = new SocksProxyAgent(proxy);
	}

	/**
	 * Fetch with optional Tor proxy support
	 * Bypasses proxy for local/private addresses
	 * @param {string} url - URL to fetch
	 * @param {any} options - Fetch options (method, headers, body, etc.)
	 * @param {boolean} public_only - A direct connection refuses a host that resolves to a private address, checked on the address it dials
	 * @returns {Promise<Response>} Fetch Response object
	 */
	async fetchWithProxy(url: string, options?: any, public_only = false): Promise<Response> {
		const agent = this.agentFor(url) ?? (public_only ? this.publicAgentFor(url) : undefined);
		return agent ? fetch(url, {agent, ...options}) : fetch(url, options);
	}

	/**
	 * Fetch from public addresses only, checking the destination of every redirect hop
	 * @param {string} url - URL to fetch
	 * @param {Pick<RequestInit, 'signal' | 'size'>} options - Timeout signal and body size cap; always a plain GET, redirects followed here up to PUBLIC_REDIRECTS_MAX
	 * @returns {Promise<Response>} The final response, or the last redirect once the limit is reached
	 * @throws Error if a hop is refused or its host doesn't resolve
	 */
	async fetchPublic(url: string, options: Pick<RequestInit, 'signal' | 'size'> = {}): Promise<Response> {
		const {signal, size} = options;
		let target = url;
		for (let hops = 0; ; hops++) {
			if (!(await assertPublicDestination(target, !!this.agent)))
				throw new Error(`Could not resolve host ${new URL(target).hostname}`);
			const response = await this.fetchWithProxy(target, {signal, size, redirect: 'manual'}, true);
			const location = response.status >= 300 && response.status < 400 ? response.headers.get('location') : null;
			if (!location || hops >= PUBLIC_REDIRECTS_MAX) return response;
			(response.body as Readable | null)?.destroy();
			target = new URL(location, target).href;
		}
	}

	/** The direct agent for a URL's scheme that dials only public addresses */
	private publicAgentFor(url: string): HttpAgent {
		return new URL(url).protocol === 'https:' ? this.public_https : this.public_http;
	}

	/** The Tor proxy agent a connection to this URL goes through; none for local addresses or without a proxy */
	agentFor(url: string): SocksProxyAgent | undefined {
		return this.agent && !isLocalAddress(url) ? this.agent : undefined;
	}

	onModuleDestroy() {
		if (this.agent) {
			this.agent.destroy();
			this.logger.log('Proxy agent destroyed');
		}
	}
}
