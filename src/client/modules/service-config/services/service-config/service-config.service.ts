/* Core Dependencies */
import {Injectable, inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
/* Vendor Dependencies */
import {map, type Observable} from 'rxjs';
/* Application Dependencies */
import {getApiQuery} from '@client/modules/api/helpers/api.helpers';
import {ApiService} from '@client/modules/api/services/api/api.service';
import type {OrchardRes} from '@client/modules/api/types/api.types';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
/* Native Dependencies */
import {ServiceConfigConnection} from '@client/modules/service-config/classes/service-config-connection.class';
import type {ServiceConfigConnectionsResponse} from '@client/modules/service-config/types/service-config.types';
/* Local Dependencies */
import {SERVICE_CONNECTIONS_QUERY} from './service-config.queries';

@Injectable({
	providedIn: 'root',
})
export class ServiceConfigService {
	private readonly http = inject(HttpClient);
	private readonly apiService = inject(ApiService);

	/** Every service's connection, hidden values masked; the server refuses anyone but an admin. */
	public getServiceConnections(): Observable<ServiceConfigConnection[]> {
		const query = getApiQuery(SERVICE_CONNECTIONS_QUERY);
		return this.http.post<OrchardRes<ServiceConfigConnectionsResponse>>(this.apiService.api, query).pipe(
			map((response) => {
				if (response.errors) throw new OrchardErrors(response.errors);
				return response.data.service_connections.map((connection) => new ServiceConfigConnection(connection));
			}),
		);
	}
}
