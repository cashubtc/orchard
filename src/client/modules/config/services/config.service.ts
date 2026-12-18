/* Core Dependencies */
import {Injectable, inject, signal} from '@angular/core';
import {HttpClient} from '@angular/common/http';
/* Vendor Dependencies */
import {finalize, map, of, shareReplay, tap, timeout, type Observable} from 'rxjs';
/* Application Dependencies */
import {getApiQuery} from '@client/modules/api/helpers/api.helpers';
import type {OrchardRes} from '@client/modules/api/types/api.types';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
import {isAuthRedirectError, toOrchardError} from '@client/modules/error/helpers/error.helpers';
import type {OrchardError} from '@client/modules/error/types/error.types';
/* Native Dependencies */
import type {Config, ServiceStatusResponse} from '@client/modules/config/types/config';
/* Local Dependencies */
import {SERVICE_STATUS_QUERY} from './config.queries';
/* Shared Dependencies */
import type {OrchardServiceStatus} from '@shared/generated.types';

/** How long a service status request may go unanswered before it counts as failed */
const SERVICE_STATUS_TIMEOUT_MS = 15000;

@Injectable({
	providedIn: 'root',
})
export class ConfigService {
	private readonly http = inject(HttpClient);

	public readonly status_loaded = signal<boolean>(false);
	public readonly status_error = signal<OrchardError | null>(null);

	private readonly configuration = signal<Config>((window as unknown as {__config__: Config}).__config__);

	private pending: Observable<void> | null = null;

	/** Runtime config; service flags read as disabled until the server's status loads. */
	public get config(): Config {
		return this.configuration();
	}

	/* *******************************************************
		Service Status
	******************************************************** */

	/** Load the server's service flags once; a failed load is kept for display and retried on the next call. */
	public loadStatus(): Observable<void> {
		if (this.status_loaded()) return of(undefined);
		if (this.pending) return this.pending;
		const {api} = this.config;
		this.pending = this.http
			.post<OrchardRes<ServiceStatusResponse>>(`${api.proxy}/${api.path}`, getApiQuery(SERVICE_STATUS_QUERY))
			.pipe(
				// An unanswered request fails like any other and is cancelled, so the next call asks again
				timeout(SERVICE_STATUS_TIMEOUT_MS),
				map((response) => {
					if (response.errors) throw new OrchardErrors(response.errors);
					return response.data.service_status;
				}),
				tap({
					next: (services) => this.applyStatus(services),
					error: (error: unknown) => {
						if (!isAuthRedirectError(error)) this.status_error.set(toOrchardError(error));
					},
				}),
				map(() => undefined),
				finalize(() => (this.pending = null)),
				shareReplay({bufferSize: 1, refCount: false}),
			);
		return this.pending;
	}

	/** Write server flags into the config shape the rest of the client already reads. */
	private applyStatus(services: OrchardServiceStatus[]): void {
		const current = this.config;
		const find = (service: string): OrchardServiceStatus | undefined => services.find((status) => status.service === service);
		const bitcoin = find('bitcoin');
		const lightning = find('lightning');
		const taproot_assets = find('taproot_assets');
		const mint = find('mint');
		this.configuration.set({
			...current,
			bitcoin: {...current.bitcoin, enabled: bitcoin?.enabled ?? false, error: bitcoin?.error ?? null},
			lightning: {...current.lightning, enabled: lightning?.enabled ?? false, error: lightning?.error ?? null},
			taproot_assets: {...current.taproot_assets, enabled: taproot_assets?.enabled ?? false, error: taproot_assets?.error ?? null},
			mint: {
				...current.mint,
				enabled: mint?.enabled ?? false,
				error: mint?.error ?? null,
				type: mint?.type ?? current.mint.type,
				database_type: mint?.database_type ?? current.mint.database_type,
				metrics: mint?.metrics ?? false,
			},
		});
		this.status_error.set(null);
		this.status_loaded.set(true);
	}
}
