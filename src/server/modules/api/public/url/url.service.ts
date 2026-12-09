/* Core Dependencies */
import {Injectable, Logger} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
/* Application Dependencies */
import {FetchService} from '#server/modules/fetch/fetch.service';
import {assertPublicUrl} from '#server/modules/fetch/network-guard';
/* Local Dependencies */
import {OrchardPublicUrl} from './url.model.js';

@Injectable()
export class PublicUrlService {
	private readonly logger = new Logger(PublicUrlService.name);

	private readonly FETCH_TIMEOUT = 15000;
	private readonly FETCH_MAX_BYTES = 1024 * 1024;

	constructor(
		private configService: ConfigService,
		private fetchService: FetchService,
	) {}

	public async getUrlsData(urls: string[]): Promise<OrchardPublicUrl[]> {
		const promises = urls.map((url) => this.getUrlData(url));
		return await Promise.all(promises);
	}

	private async getUrlData(url: string): Promise<OrchardPublicUrl> {
		let ip_address: string | null = null;
		let has_data: boolean = false;

		/* SSRF guard: resolve DNS and reject private/reserved IPs before fetching; through Tor nothing is resolved locally, and fetchPublic checks each hop */
		if (!this.configService.get<string>('server.proxy')) {
			try {
				ip_address = await assertPublicUrl(url);
			} catch (error) {
				this.logger.warn(`SSRF blocked: ${error instanceof Error ? error.message : error}`);
				return new OrchardPublicUrl(url, null, null, has_data);
			}
		}

		let response: any;
		try {
			response = await this.fetchService.fetchPublic(url, {
				signal: AbortSignal.timeout(this.FETCH_TIMEOUT),
				size: this.FETCH_MAX_BYTES,
			});
		} catch (error) {
			this.logger.warn(`URL check failed for ${url}: ${error instanceof Error ? error.message : error}`);
			return new OrchardPublicUrl(url, null, ip_address, has_data);
		}

		try {
			await response.json();
			has_data = true;
		} catch (error) {
			this.logger.warn('Failed to parse JSON:', error);
		}

		return new OrchardPublicUrl(url, response.status, ip_address, has_data);
	}
}
