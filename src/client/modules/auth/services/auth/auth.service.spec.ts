/* Core Dependencies */
import {TestBed} from '@angular/core/testing';
import {Router} from '@angular/router';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {HttpClient, provideHttpClient, withInterceptors, withXhr} from '@angular/common/http';
/* Vendor Dependencies */
import {of} from 'rxjs';
/* Application Dependencies */
import {CacheService} from '@client/modules/cache/services/cache/cache.service';
import {LocalStorageService} from '@client/modules/cache/services/local-storage/local-storage.service';
import {errorInterceptor} from '@client/modules/error/interceptors/error.interceptor';
/* Local Dependencies */
import {AuthService} from './auth.service';

describe('AuthService', () => {
	let service: AuthService;

	beforeEach(() => {
		TestBed.configureTestingModule({
			providers: [provideHttpClient(withXhr(), withInterceptors([errorInterceptor])), provideHttpClientTesting()],
		});
		service = TestBed.inject(AuthService);
	});

	it('should be created', () => {
		expect(service).toBeTruthy();
	});

	it('starts a session with every cached response dropped, so nothing a previous user loaded carries over', () => {
		const storage = TestBed.inject(LocalStorageService);
		const clear_spy = spyOn(TestBed.inject(CacheService), 'clearCache');
		const token_spy = spyOn(storage, 'setAuthToken');
		const refresh_spy = spyOn(storage, 'setRefreshToken');
		spyOn(TestBed.inject(HttpClient), 'post').and.returnValue(
			of({data: {auth_authentication: {access_token: 'access', refresh_token: 'refresh'}}}),
		);
		service.authenticate('bob', 'secret').subscribe();
		expect(clear_spy).toHaveBeenCalledOnceWith();
		expect(token_spy).toHaveBeenCalledWith('access');
		expect(refresh_spy).toHaveBeenCalledWith('refresh');
	});

	it('keeps the login when an expired access token encounters a server error during refresh', () => {
		const http = TestBed.inject(HttpTestingController);
		spyOn(TestBed.inject(LocalStorageService), 'getRefreshToken').and.returnValue('refresh');
		const clear = spyOn(service, 'clearAuthCache');
		const navigate = spyOn(TestBed.inject(Router), 'navigate');
		const rejected = jasmine.createSpy('rejected');
		TestBed.inject(HttpClient)
			.get('/test', {headers: {Authorization: 'Bearer access'}})
			.subscribe({error: rejected});
		http.expectOne('/test').flush({errors: [{message: 'AuthenticationError'}]});
		http.expectOne((req) => req.headers.get('Authorization') === 'Bearer refresh').flush({
			errors: [{message: 'UserError', extensions: {code: 70001}}],
		});
		expect(rejected).toHaveBeenCalledTimes(1);
		expect(clear).not.toHaveBeenCalled();
		expect(navigate).not.toHaveBeenCalled();
		http.verify();
	});
});
