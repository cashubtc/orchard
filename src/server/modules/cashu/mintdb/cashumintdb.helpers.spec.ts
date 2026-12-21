/* Core Dependencies */
import {describe, expect, it} from '@jest/globals';

/* Native Dependencies */
import {extractRequestString, getPgToolError, getPostgresSslMode, isMintDatabaseCaMissing} from './cashumintdb.helpers.js';

describe('extractRequestString', () => {
	const address = 'bcrt1qk6j0nzv6p2dy84ff6h0ukwv0309xct2huplpu5';

	it.each(['Orchard teller withdrawal', '{"account":"local","reference":"42"}', '  opaque request  '])(
		'extracts a custom payment request without interpreting its content: %s',
		(request: string) => {
			expect(extractRequestString(JSON.stringify({Custom: {method: 'branch', request}}))).toBe(request);
		},
	);

	it.each([JSON.stringify({Onchain: {address}}), JSON.stringify({onchain: {address}})])(
		'extracts the destination address from an onchain request: %s',
		(request: string) => {
			expect(extractRequestString(request)).toBe(address);
		},
	);

	it.each([
		{request: {offer: 'lno1offer'}, expected: 'lno1offer'},
		{request: {Bolt12: {offer: 'lno1offer'}}, expected: 'lno1offer'},
		{request: {bolt12: {offer: 'lno1offer'}}, expected: 'lno1offer'},
		{request: {bolt11: 'lnbc1invoice'}, expected: 'lnbc1invoice'},
		{request: {Bolt11: 'lnbc1invoice'}, expected: 'lnbc1invoice'},
		{request: {Bolt11: {bolt11: 'lnbc1invoice'}}, expected: 'lnbc1invoice'},
		{request: {invoice: 'lnbc1invoice'}, expected: 'lnbc1invoice'},
		{request: {offer: 'lno1offer', invoice: 'lnbc1invoice'}, expected: 'lno1offer'},
	])('preserves Lightning request extraction: $request', ({request, expected}) => {
		expect(extractRequestString(JSON.stringify(request))).toBe(expected);
	});

	it.each([address, 'lnbc1invoice', 'lno1offer', 'custom-payment-request'])('preserves bare requests: %s', (request: string) => {
		expect(extractRequestString(`  ${request}  `)).toBe(request);
	});

	it.each([
		'{invalid json',
		JSON.stringify({Onchain: null}),
		JSON.stringify({Onchain: {}}),
		JSON.stringify({Onchain: {address: ''}}),
		JSON.stringify({Onchain: {address: 123}}),
		JSON.stringify({Onchain: {address: {value: address}}}),
		JSON.stringify({Custom: {address}}),
		JSON.stringify({Custom: null}),
		JSON.stringify({Custom: {request: ''}}),
		JSON.stringify({Custom: {request: 123}}),
		JSON.stringify({Custom: {request: {account: 'local'}}}),
	])('preserves unrecognized or malformed requests: %s', (request: string) => {
		expect(extractRequestString(`  ${request}  `)).toBe(request);
	});

	it.each([undefined, null, ''])('returns null for a missing request: %s', (request) => {
		expect(extractRequestString(request)).toBeNull();
	});
});

describe('getPgToolError', () => {
	it('picks the error line over the failed command that follows it', () => {
		const stderr =
			'pg_restore: error: could not execute query: ERROR:  must be able to SET ROLE "cashu"\nCommand was: ALTER TABLE public.proof OWNER TO cashu;\n\n';
		expect(getPgToolError(stderr)).toBe('pg_restore: error: could not execute query: ERROR:  must be able to SET ROLE "cashu"');
	});

	it('falls back to the last nonempty line', () => {
		expect(getPgToolError('pg_restore: warning: something odd\nconnection lost\n')).toBe('connection lost');
	});

	it('returns undefined when nothing was written', () => {
		expect(getPgToolError('\n')).toBeUndefined();
	});
});

describe('getPostgresSslMode', () => {
	it.each([
		['postgres://db/mint', undefined],
		['postgres://db/mint?ssl=true', null],
		['postgres://db/mint?sslmode=Verify-Full&x=1', 'verify-full'],
	])('reads the sslmode of %s', (connection_string, sslmode) => {
		expect(getPostgresSslMode(connection_string)).toBe(sslmode);
	});
});

describe('isMintDatabaseCaMissing', () => {
	it.each([
		['verify-ca', true],
		['verify-full', true],
		['require', false],
	])('flags a postgres URL with sslmode=%s and no CA: %s', (sslmode, missing) => {
		const config = {database_type: 'postgres', database: `postgres://db/mint?sslmode=${sslmode}`} as any;
		expect(isMintDatabaseCaMissing(config)).toBe(missing);
	});

	it('is false once a CA is set, and for sqlite', () => {
		const config = {database_type: 'postgres', database: 'postgres://db?sslmode=verify-ca', database_ca: '/ca'} as any;
		expect(isMintDatabaseCaMissing(config)).toBe(false);
		expect(isMintDatabaseCaMissing({database_type: 'sqlite', database: '/ssl/verify-ca.sqlite'} as any)).toBe(false);
	});
});
