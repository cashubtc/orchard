/* Core Dependencies */
import {TestBed} from '@angular/core/testing';
import {HttpClient} from '@angular/common/http';
/* Vendor Dependencies */
import {of} from 'rxjs';
/* Application Dependencies */
import {CacheService} from '@client/modules/cache/services/cache/cache.service';
import {LocalStorageService} from '@client/modules/cache/services/local-storage/local-storage.service';
/* Local Dependencies */
import {AuthService} from './auth.service';

describe('AuthService', () => {
	let service: AuthService;

	beforeEach(() => {
		TestBed.configureTestingModule({});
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
});
