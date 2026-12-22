/* Core Dependencies */
import {Injectable} from '@nestjs/common';
/* Application Dependencies */
import {FetchService} from '#server/modules/fetch/fetch.service';
/* Local Dependencies */
import {parsePrometheusText} from './prometheus.helpers.js';
import type {PromFamily} from './prometheus.types.js';

// Bounds a scrape so a hung endpoint (accepts the connection but never responds, e.g. a stalled Tor hop) can't leave a fetch pending forever
const SCRAPE_TIMEOUT_MS = 15_000;

@Injectable()
export class PrometheusService {
	constructor(private fetchService: FetchService) {}

	/**
	 * Scrapes a prometheus exporter endpoint and parses the response.
	 * Aborts (and rejects) if the endpoint does not respond within the time limit.
	 * @param {string} url - Full URL of the metrics endpoint (e.g. http://host:9090/metrics)
	 * @param {number} timeout_ms - Time limit, SCRAPE_TIMEOUT_MS unless given
	 * @returns {Promise<PromFamily[]>} Parsed metric families
	 */
	async scrapeMetrics(url: string, timeout_ms: number = SCRAPE_TIMEOUT_MS): Promise<PromFamily[]> {
		const response = await this.fetchService.fetchWithProxy(url, {method: 'GET', signal: AbortSignal.timeout(timeout_ms)});
		if (!response.ok) throw new Error(`Prometheus endpoint returned ${response.status} for ${url}`);
		return parsePrometheusText(await response.text());
	}
}
