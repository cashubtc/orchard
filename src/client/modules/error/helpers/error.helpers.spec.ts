/* Core Dependencies */
import {HttpErrorResponse} from '@angular/common/http';
/* Vendor Dependencies */
import {TimeoutError} from 'rxjs';
/* Native Dependencies */
import {
	CONNECTION_ERROR_CODE,
	formatOrchardError,
	getRequestErrorDescription,
	getRequestErrorMessage,
	isAuthRedirectError,
	toConnectionError,
	toOrchardError,
	toServiceConfigError,
} from './error.helpers';
import {OrchardErrors} from '@client/modules/error/classes/error.class';

describe('Orchard error formatting', () => {
	it('shows the backend diagnostic as the description, keeping the title from the code', () => {
		const details = 'A configuration apply is pending; restart cdk-mintd before making management RPC changes';
		const error = new OrchardErrors([{message: 'MintRpcActionError', extensions: {code: 40006, details}}]).errors[0];
		const info = formatOrchardError(error);
		expect(info.title).toBe('MINT RPC ACTION ERROR');
		expect(info.description).toBe(details);
		expect(error.getFullError()).toBe(`${details} : 40006`);
	});

	it('falls back to the catalog description when the backend sent no details', () => {
		const error = new OrchardErrors([{message: 'MintRpcActionError', extensions: {code: 40006}}]).errors[0];
		expect(error.getFullError()).toBe('The mint RPC action failed. Check the event log for details. : 40006');
	});

	it('falls back to the catalog description when the details are blank', () => {
		const error = new OrchardErrors([{message: 'MintRpcActionError', extensions: {code: 40006, details: '   '}}]).errors[0];
		expect(error.getFullError()).toBe('The mint RPC action failed. Check the event log for details. : 40006');
	});

	it('also gives existing RPC connection errors friendly toast wording', () => {
		const error = new OrchardErrors([{message: 'MintRpcConnectionError', extensions: {code: 40005}}]).errors[0];
		expect(error.getFullError()).toBe('Orchard was unable to connect to the mint RPC : 40005');
	});

	it('explains a throttled request instead of naming the throttler', () => {
		const error = new OrchardErrors([{message: 'ThrottlerError', extensions: {code: 10005}}]).errors[0];
		expect(formatOrchardError(error).description).toBe('Too many attempts, please try again later.');
	});

	it('retains the message and code for errors outside the public message catalog', () => {
		const error = new OrchardErrors([{message: 'FutureError', extensions: {code: 99999}}]).errors[0];
		expect(formatOrchardError(error).title).toBe('UNKNOWN ERROR');
		expect(error.getFullError()).toBe('FutureError : 99999');
	});

	it('prefers the backend diagnostic over the message for an uncatalogued code', () => {
		const error = new OrchardErrors([{message: 'FutureError', extensions: {code: 99999, details: 'backend said this'}}]).errors[0];
		const info = formatOrchardError(error);
		expect(info.title).toBe('UNKNOWN ERROR');
		expect(info.description).toBe('backend said this');
	});
});

describe('isAuthRedirectError', () => {
	it('matches the error interceptor session failures', () => {
		expect(isAuthRedirectError({type: 'auth_error', response: {}})).toBeTrue();
		expect(isAuthRedirectError({type: 'refresh_error', response: {}})).toBeTrue();
	});

	it('ignores transport failures, which also carry a type property', () => {
		const transport_error = new HttpErrorResponse({status: 502, url: '/proxy/api'});
		expect('type' in transport_error).toBeTrue();
		expect(isAuthRedirectError(transport_error)).toBeFalse();
	});

	it('ignores Orchard errors and non-objects', () => {
		const orchard_error = new OrchardErrors([{message: 'MintRpcActionError', extensions: {code: 40006}}]);
		for (const error of [orchard_error, null, undefined, 'auth_error', 40006]) expect(isAuthRedirectError(error)).toBeFalse();
	});
});

describe('getRequestErrorMessage', () => {
	it("gives Orchard's own error with its code", () => {
		const errors = new OrchardErrors([{message: 'EcashWalletError', extensions: {code: 70001, details: 'Mint not found'}}]);
		expect(getRequestErrorMessage(errors)).toBe('Mint not found : 70001');
	});

	it("explains a request that never reached Orchard's server", () => {
		expect(getRequestErrorMessage(new HttpErrorResponse({status: 0}))).toBe(
			"Orchard's server did not respond. Check that it is running, then retry.",
		);
	});

	it('stays quiet while the session redirect handles the failure', () => {
		expect(getRequestErrorMessage({type: 'auth_error'})).toBeNull();
	});
});

describe('getRequestErrorDescription', () => {
	it("gives Orchard's own error without its code, or why the server couldn't be reached", () => {
		const errors = new OrchardErrors([{message: 'EcashWalletError', extensions: {code: 70001, details: 'Mint not found'}}]);
		expect(getRequestErrorDescription(errors)).toBe('Mint not found');
		expect(getRequestErrorDescription(new HttpErrorResponse({status: 0}))).toBe(
			"Orchard's server did not respond. Check that it is running, then retry.",
		);
	});
});

describe('toOrchardError', () => {
	it("gives Orchard's first error, or why the server couldn't be reached", () => {
		const errors = new OrchardErrors([{message: 'SettingError', extensions: {code: 10001, details: 'Bad status'}}]);
		expect(toOrchardError(errors)).toBe(errors.errors[0]);
		expect(toOrchardError(new OrchardErrors([])).code).toBe(CONNECTION_ERROR_CODE);
		expect(toOrchardError(new HttpErrorResponse({status: 0})).code).toBe(CONNECTION_ERROR_CODE);
	});
});

describe('toConnectionError', () => {
	it('explains a request that got no response', () => {
		const error = toConnectionError(new HttpErrorResponse({status: 0, url: '/proxy/api'}));
		expect(formatOrchardError(error)).toEqual({
			title: 'ORCHARD CONNECTION ERROR',
			description: "Orchard's server did not respond. Check that it is running, then retry.",
		});
		expect(error.code).toBe(CONNECTION_ERROR_CODE);
	});

	it('names the HTTP status when a proxy answered for the server', () => {
		const error = toConnectionError(new HttpErrorResponse({status: 502, statusText: 'Bad Gateway', url: '/proxy/api'}));
		expect(formatOrchardError(error).description).toBe(
			"Orchard's server responded with HTTP 502 Bad Gateway. Check that it is running, then retry.",
		);
	});

	it('explains a request the server never answered', () => {
		const error = toConnectionError(new TimeoutError());
		expect(formatOrchardError(error).description).toBe("Orchard's server timed out. Check that it is running, then retry.");
		expect(error.code).toBe(CONNECTION_ERROR_CODE);
	});

	it('uses the thrown message for other failures, and the catalog text when there is none', () => {
		expect(formatOrchardError(toConnectionError(new TypeError('response.data is null'))).description).toBe('response.data is null');
		expect(formatOrchardError(toConnectionError('boom')).description).toBe(
			'Orchard could not get a usable response from its server. Check that it is running, then retry.',
		);
	});

	it('can be cloned into router state, unlike the raw HTTP error', () => {
		const http_error = new HttpErrorResponse({status: 502, statusText: 'Bad Gateway', url: '/proxy/api'});
		expect(() => structuredClone(toConnectionError(http_error))).not.toThrow();
	});
});

describe('toServiceConfigError', () => {
	it('shows the server message verbatim under the service configuration title', () => {
		const message = 'MINT_DATABASE file not found at "/data/mint.sqlite3".';
		expect(formatOrchardError(toServiceConfigError(message))).toEqual({title: 'SERVICE CONFIGURATION ERROR', description: message});
	});
});
