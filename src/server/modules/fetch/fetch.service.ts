/* Core Dependencies */
import {Injectable, Logger, type OnModuleDestroy} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
import {Agent as HttpAgent} from 'http';
import {Agent as HttpsAgent} from 'https';
/* Vendor Dependencies */
import fetch, {Response} from 'node-fetch';
import {SocksProxyAgent} from 'socks-proxy-agent';
/* Local Dependencies */
import {isLocalAddress, lookupPublic} from './network-guard.js';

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
		this.logger.log(`Using tor proxy for external requests: ${server_proxy}`);
		this.agent = new SocksProxyAgent(server_proxy);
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
