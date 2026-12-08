/* Core Dependencies */
import {Injectable} from '@angular/core';
/* Vendor Dependencies */
import {Client, createClient} from 'graphql-ws';
/* Application Dependencies */
import {ConfigService} from '@client/modules/config/services/config.service';
import {LocalStorageService} from '@client/modules/cache/services/local-storage/local-storage.service';
/* Native Dependencies */
import {deriveWsScheme} from '@client/modules/api/helpers/api.helpers';

const SOCKET_LINGER_MS = 3000;

@Injectable({
	providedIn: 'root',
})
export class ApiService {
	public api: string;

	private client: Client | null = null;
	private client_token: string | null = null;

	constructor(
		private configService: ConfigService,
		private localStorageService: LocalStorageService,
	) {
		this.api = `${this.configService.config.api.proxy}/${this.configService.config.api.path}`;
	}

	/** The socket client for the stored access token, a new one once it changes: the server checks a socket's token on every subscription, and an old client closes once its last one ends */
	public get gql_client(): Client {
		const token = this.localStorageService.getAuthToken();
		if (this.client && token === this.client_token) return this.client;
		this.client_token = token;
		this.client = this.createSocketClient(token);
		return this.client;
	}

	/** A socket client that opens on its first subscription, signed in with the given token */
	private createSocketClient(token: string | null): Client {
		const ws_scheme = deriveWsScheme(window.location.protocol);
		return createClient({
			url: `${ws_scheme}//${window.location.host}${this.api}`,
			connectionParams: {authorization: token ?? ''},
			lazy: true,
			/** Keeps the socket open briefly once the last subscription ends, so one watch handing over to the next (a panel closing to its page) doesn't reconnect */
			lazyCloseTimeout: SOCKET_LINGER_MS,
			/** Subscribe through ApiSocketService, which owns the auth-refresh retry; don't double-retry here. */
			retryAttempts: 0,
		});
	}
}
