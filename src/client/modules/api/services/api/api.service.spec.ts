/* Core Dependencies */
import {TestBed} from '@angular/core/testing';
/* Application Dependencies */
import {LocalStorageService} from '@client/modules/cache/services/local-storage/local-storage.service';
/* Local Dependencies */
import {ApiService} from './api.service';

describe('ApiService', () => {
	let service: ApiService;

	beforeEach(() => {
		TestBed.configureTestingModule({});
		service = TestBed.inject(ApiService);
	});

	it('should be created', () => {
		expect(service).toBeTruthy();
	});

	it('exposes a graphql-ws client with subscribe/dispose', () => {
		expect(service.gql_client).toBeTruthy();
		expect(typeof service.gql_client.subscribe).toBe('function');
		expect(typeof service.gql_client.dispose).toBe('function');
	});

	it('hands out a new client once the access token changes, so new subscriptions sign in with it', () => {
		let token: string | null = 'first';
		spyOn(TestBed.inject(LocalStorageService), 'getAuthToken').and.callFake(() => token);
		const first = service.gql_client;
		expect(service.gql_client).toBe(first);
		token = 'renewed';
		expect(service.gql_client).not.toBe(first);
	});
});
