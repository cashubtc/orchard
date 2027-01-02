/* Core Dependencies */
import {Injectable, inject} from '@angular/core';
import {Router} from '@angular/router';
/* Vendor Dependencies */
import {catchError, Observable, retry, throwError} from 'rxjs';
/* Application Dependencies */
import {AuthService} from '@client/modules/auth/services/auth/auth.service';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
import {hasOrchardError, isAuthRedirectError} from '@client/modules/error/helpers/error.helpers';
/* Native Dependencies */
import {getApiQuery} from '@client/modules/api/helpers/api.helpers';
import {ApiService} from '@client/modules/api/services/api/api.service';
import {OrchardRes} from '@client/modules/api/types/api.types';
/* Shared Dependencies */
import {OrchardErrorCode} from '@shared/generated.types';

@Injectable({
	providedIn: 'root',
})
export class ApiSocketService {
	private readonly apiService = inject(ApiService);
	private readonly authService = inject(AuthService);
	private readonly router = inject(Router);

	/* *******************************************************
		Subscriptions
	******************************************************** */

	/**
	 * A GraphQL subscription as an Observable of each message's data: the socket opens on subscribe and closes on unsubscribe.
	 * An expired access token is refreshed and the subscription reopened once; GraphQL errors arrive as OrchardErrors.
	 * @param {string} query - The subscription document
	 * @param {Record<string, unknown>} variables - Its variables
	 * @returns {Observable<T>} Each message's data, completing when the server does
	 */
	public subscribe<T>(query: string, variables: Record<string, unknown>): Observable<T> {
		return this.open<T>(query, variables).pipe(retry({count: 1, delay: (error) => this.renewOnExpiry(error)}));
	}

	/** One socket subscription; GraphQL errors fail it as OrchardErrors */
	private open<T>(query: string, variables: Record<string, unknown>): Observable<T> {
		return new Observable<T>((subscriber) =>
			this.apiService.gql_client.subscribe<T>(getApiQuery(query, variables), {
				next: (response) => {
					if (response.errors) subscriber.error(this.toError(response.errors));
					else if (response.data) subscriber.next(response.data);
				},
				error: (error) => subscriber.error(this.toError(error)),
				complete: () => subscriber.complete(),
			}),
		);
	}

	/** GraphQL errors as OrchardErrors, anything else (a closed socket) as graphql-ws gives it */
	private toError(error: unknown): unknown {
		return Array.isArray(error) ? new OrchardErrors(error as OrchardRes<unknown>['errors']) : error;
	}

	/** A fresh access token when the session expired, so the subscription reopens; the sign-in page when it can't be renewed; anything else ends it */
	private renewOnExpiry(error: unknown): Observable<unknown> {
		if (!hasOrchardError(error, OrchardErrorCode.AuthenticationError)) return throwError(() => error);
		return this.authService.refreshToken().pipe(
			catchError((refresh_error) => {
				if (!isAuthRedirectError(refresh_error) && !this.authService.getRefreshToken()) this.router.navigate(['/auth']);
				return throwError(() => refresh_error);
			}),
		);
	}
}
