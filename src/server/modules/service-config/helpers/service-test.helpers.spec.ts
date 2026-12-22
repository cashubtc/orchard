/* Core Dependencies */
import {expect} from '@jest/globals';
/* Native Dependencies */
import {ServiceCheckFailure} from '#server/modules/service-config/enums/service-test.enums';
/* Local Dependencies */
import {
	classifyServiceFailure,
	describeServiceError,
	getServiceUrlPasswords,
	redactServiceDiagnostic,
	sanitizeServiceIdentity,
} from './service-test.helpers.js';

describe('long upstream text', () => {
	it.each([' ', 'x', '://'])('of repeated %p is handled at once', (part) => {
		const start = performance.now();
		const description = describeServiceError(new Error(`a${part.repeat(100_000)}b`));
		classifyServiceFailure(description);
		redactServiceDiagnostic(description);
		expect(performance.now() - start).toBeLessThan(1000);
	});
});

describe('describeServiceError', () => {
	it.each([
		['the message alone', new Error('Bitcoin RPC getblockchaininfo: HTTP 401'), 'Bitcoin RPC getblockchaininfo: HTTP 401'],
		[
			'a code the message lacks',
			Object.assign(new Error('password authentication failed'), {code: '28P01'}),
			'28P01: password authentication failed',
		],
		[
			'a code the message has once',
			Object.assign(new Error('connect ECONNREFUSED ::1:1'), {code: 'ECONNREFUSED'}),
			'connect ECONNREFUSED ::1:1',
		],
		['a code without a message', Object.assign(new Error(''), {code: 'ECONNREFUSED'}), 'ECONNREFUSED'],
		[
			'a gRPC message without repeating its number',
			Object.assign(new Error('14 UNAVAILABLE: gone'), {code: 14}),
			'14 UNAVAILABLE: gone',
		],
		['no empty resolution note', new Error('Last error: refused. Resolution note: '), 'Last error: refused.'],
		[
			'a resolution note that says something',
			new Error('Last error: refused. Resolution note: stale address'),
			'Last error: refused. Resolution note: stale address',
		],
		['an aborted fetch as a timeout', Object.assign(new Error('aborted'), {name: 'AbortError'}), 'timed out after 5000ms'],
		['something that is not an Error', 'plain', 'plain'],
	])('gives %s', (_label, error, description) => {
		expect(describeServiceError(error)).toBe(description);
	});
});

describe('classifyServiceFailure', () => {
	it.each([
		['Bitcoin RPC getblockchaininfo: ECONNREFUSED', ServiceCheckFailure.unreachable],
		['14 UNAVAILABLE: Name resolution failed for target dns:node:10009', ServiceCheckFailure.unreachable],
		['SQLITE_CANTOPEN: unable to open database file', ServiceCheckFailure.unreachable],
		['4 DEADLINE_EXCEEDED: Deadline exceeded after 5.001s', ServiceCheckFailure.timeout],
		['Bitcoin RPC getblockchaininfo: timed out after 5000ms', ServiceCheckFailure.timeout],
		['timeout expired', ServiceCheckFailure.timeout],
		['14 UNAVAILABLE: Last error: Error: unable to verify the first certificate', ServiceCheckFailure.certificate],
		['DEPTH_ZERO_SELF_SIGNED_CERT: self-signed', ServiceCheckFailure.certificate],
		['The server does not support SSL connections', ServiceCheckFailure.certificate],
		['2 UNKNOWN: verification failed: signature mismatch after caveat verification', ServiceCheckFailure.credentials],
		['Bitcoin RPC getblockchaininfo: HTTP 401', ServiceCheckFailure.credentials],
		['Prometheus endpoint returned 403 for http://mint/metrics', ServiceCheckFailure.credentials],
		['28P01: password authentication failed for user "cashu"', ServiceCheckFailure.credentials],
		['14 UNAVAILABLE: Last error: read ECONNRESET', ServiceCheckFailure.dropped],
		['Connection terminated unexpectedly', ServiceCheckFailure.dropped],
		['HTTP 404', ServiceCheckFailure.unknown],
	])('%s is %s', (description, failure) => {
		expect(classifyServiceFailure(description)).toBe(failure);
	});

	it('ignores words in a URL', () => {
		expect(classifyServiceFailure('No Prometheus metrics at http://tls-timeout.example/metrics')).toBe(ServiceCheckFailure.unknown);
	});
});

describe('redactServiceDiagnostic', () => {
	it('removes every secret, longest first', () => {
		expect(redactServiceDiagnostic('sent 0201abcdef00 and 0201abcdef', ['0201abcdef', '0201abcdef00'])).toBe(
			'sent [redacted] and [redacted]',
		);
	});

	it('removes a short secret only as a whole word', () => {
		expect(redactServiceDiagnostic('rpc said "rpc", not rpcuser', ['rpc'])).toBe('[redacted] said "[redacted]", not rpcuser');
	});

	it('treats a secret as text, not a pattern', () => {
		expect(redactServiceDiagnostic('bad p.*$(word) here', ['p.*$(word)'])).toBe('bad [redacted] here');
	});

	it('removes a PEM block, whole or cut off', () => {
		expect(redactServiceDiagnostic('a -----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY----- b')).toBe('a [redacted] b');
		expect(redactServiceDiagnostic('a -----BEGIN PRIVATE KEY-----\nAAAA')).toBe('a [redacted]');
	});

	it.each([
		['postgres://user:pass@db:5432/mint is down', 'postgres://[redacted]@db:5432/mint is down'],
		['request to http://mint/metrics?token=abc failed', 'request to http://mint/metrics failed'],
	])('strips credentials from the URL in %p', (text, redacted) => {
		expect(redactServiceDiagnostic(text)).toBe(redacted);
	});

	it('limits the length after redacting', () => {
		const redacted = redactServiceDiagnostic(`${'x'.repeat(295)} 0201abcdef`, ['0201abcdef']);
		expect(redacted).toHaveLength(300);
		expect(redacted).not.toContain('0201');
	});

	it('ignores missing secrets', () => {
		expect(redactServiceDiagnostic('connect failed', [undefined, ''])).toBe('connect failed');
	});
});

describe('getServiceUrlPasswords', () => {
	it.each([
		['postgres://user:p%40ss@db/mint', ['p%40ss', 'p@ss']],
		['postgres://user@db/mint?password=hidden', ['hidden']],
		['postgres://user@db/mint', []],
		['/data/mint.sqlite3', []],
		[undefined, []],
	])('%p carries %p', (value, passwords) => {
		expect(getServiceUrlPasswords(value)).toEqual(passwords);
	});
});

describe('sanitizeServiceIdentity', () => {
	it('keeps well-formed fields', () => {
		const answer = {name: 'alice', version: '0.19', network: 'regtest', block_height: 0};
		expect(sanitizeServiceIdentity(answer)).toEqual(answer);
	});

	it('blanks what is missing, empty or of another type', () => {
		const blank = {name: null, version: null, network: null, block_height: null};
		expect(sanitizeServiceIdentity({})).toEqual(blank);
		expect(sanitizeServiceIdentity({name: '', version: {a: 1}, network: 7, block_height: '12'})).toEqual(blank);
	});

	it.each([-1, 1.5, 2 ** 31])('drops %p, which is no GraphQL block height', (block_height) => {
		expect(sanitizeServiceIdentity({block_height}).block_height).toBeNull();
	});

	it('redacts a credential the far side echoes', () => {
		expect(sanitizeServiceIdentity({name: 'got hunter2hunter2'}, ['hunter2hunter2']).name).toBe('got [redacted]');
	});
});
