/* Core Dependencies */
import {TestBed} from '@angular/core/testing';
import {Router} from '@angular/router';
/* Vendor Dependencies */
import {of, throwError} from 'rxjs';
import type {Sink} from 'graphql-ws';
/* Application Dependencies */
import {AuthService} from '@client/modules/auth/services/auth/auth.service';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
/* Native Dependencies */
import {ApiService} from '@client/modules/api/services/api/api.service';
/* Shared Dependencies */
import type {OrchardAuthentication} from '@shared/generated.types';
/* Local Dependencies */
import {ApiSocketService} from './api-socket.service';

const QUERY = 'subscription Watch($id: ID!) { watch(id: $id) { id } }';
/** What the server sends when the access token has expired */
const EXPIRED = [{message: 'AuthenticationError', extensions: {code: 10002}}];

describe('ApiSocketService', () => {
	let service: ApiSocketService;
	let auth_service: AuthService;
	let subscribe_spy: jasmine.Spy;
	let dispose: jasmine.Spy;

	/** The sink graphql-ws was handed on its nth subscribe */
	function sinkAt(index: number): Sink<{data?: unknown; errors?: unknown[]}> {
		return subscribe_spy.calls.argsFor(index)[1];
	}

	beforeEach(() => {
		TestBed.configureTestingModule({});
		service = TestBed.inject(ApiSocketService);
		auth_service = TestBed.inject(AuthService);
		dispose = jasmine.createSpy('dispose');
		subscribe_spy = spyOn(TestBed.inject(ApiService).gql_client, 'subscribe').and.returnValue(dispose);
	});

	it('should be created', () => {
		expect(service).toBeTruthy();
	});

	it('emits each message’s data and completes when the server does', () => {
		const seen: unknown[] = [];
		let completed = false;
		service.subscribe(QUERY, {id: '1'}).subscribe({next: (data) => seen.push(data), complete: () => (completed = true)});
		sinkAt(0).next({data: {watch: {id: '1'}}});
		sinkAt(0).complete();
		expect(subscribe_spy.calls.argsFor(0)[0]).toEqual({query: QUERY, variables: {id: '1'}});
		expect(seen).toEqual([{watch: {id: '1'}}]);
		expect(completed).toBeTrue();
	});

	it('closes the socket when the subscriber leaves', () => {
		service.subscribe(QUERY, {id: '1'}).subscribe().unsubscribe();
		expect(dispose).toHaveBeenCalledTimes(1);
	});

	it('fails with OrchardErrors when a message carries errors', () => {
		let failure: unknown;
		service.subscribe(QUERY, {id: '1'}).subscribe({error: (error) => (failure = error)});
		sinkAt(0).next({errors: [{message: 'EcashWalletError', extensions: {code: 120001, details: 'Operation not found'}}]});
		expect(failure).toBeInstanceOf(OrchardErrors);
		expect((failure as OrchardErrors).errors[0].details).toBe('Operation not found');
	});

	it('renews an expired session and reopens once, failing on a second expiry', () => {
		const refresh_spy = spyOn(auth_service, 'refreshToken').and.returnValue(of({} as OrchardAuthentication));
		const seen: unknown[] = [];
		let failure: unknown;
		service.subscribe(QUERY, {id: '1'}).subscribe({next: (data) => seen.push(data), error: (error) => (failure = error)});
		sinkAt(0).error(EXPIRED);
		expect(refresh_spy).toHaveBeenCalledTimes(1);
		expect(subscribe_spy.calls.argsFor(1)[0]).toEqual({query: QUERY, variables: {id: '1'}});
		sinkAt(1).next({data: {watch: {id: '1'}}});
		sinkAt(1).error(EXPIRED);
		expect(seen).toEqual([{watch: {id: '1'}}]);
		expect(refresh_spy).toHaveBeenCalledTimes(1);
		expect((failure as OrchardErrors).errors[0].message).toBe('AuthenticationError');
	});

	it('does not repeat the interceptor redirect when renewal is rejected', () => {
		const rejection = {type: 'refresh_error'};
		spyOn(auth_service, 'refreshToken').and.returnValue(throwError(() => rejection));
		spyOn(auth_service, 'getRefreshToken').and.returnValue(null);
		const navigate = spyOn(TestBed.inject(Router), 'navigate');
		const failed = jasmine.createSpy('failed');
		service.subscribe(QUERY, {id: '1'}).subscribe({error: failed});
		sinkAt(0).error(EXPIRED);
		expect(failed).toHaveBeenCalledOnceWith(rejection);
		expect(navigate).not.toHaveBeenCalled();
	});

	it('sends the user to sign in when the session cannot be renewed', () => {
		spyOn(auth_service, 'refreshToken').and.returnValue(throwError(() => new Error('Refresh token expired')));
		const navigate_spy = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
		let failure: unknown;
		service.subscribe(QUERY, {id: '1'}).subscribe({error: (error) => (failure = error)});
		sinkAt(0).error(EXPIRED);
		expect(navigate_spy).toHaveBeenCalledWith(['/auth']);
		expect((failure as Error).message).toBe('Refresh token expired');
	});
});
