/* Core Dependencies */
import {expect} from '@jest/globals';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
/* Application Dependencies */
import {CredentialService} from '#server/modules/credential/credential.service';
/* Native Dependencies */
import {SERVICE_DEFINITIONS} from '#server/modules/service-config/constants/service-config.constants';
import {ServiceKind} from '#server/modules/service-config/enums/service-config.enums';
import {normalizeServiceConfig, readServiceInput} from '#server/modules/service-config/helpers/service-config.helpers';
import type {ServiceInputValues} from '#server/modules/service-config/types/service-test.types';
/* Local Dependencies */
import {ServiceCheckInput} from './service-check-input.class.js';

const CERTIFICATE = '-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----';
const PRIVATE_KEY = '-----BEGIN EC PRIVATE KEY-----\nAAAA\n-----END EC PRIVATE KEY-----';

describe('ServiceCheckInput', () => {
	let temp_dir: string;

	/** Input that names each field in brackets, typed unless told otherwise */
	function createInput(service: ServiceKind, values: ServiceInputValues, typed = true): ServiceCheckInput {
		const definition = SERVICE_DEFINITIONS[service];
		const config = normalizeServiceConfig(service, readServiceInput(definition, values));
		return new ServiceCheckInput(definition, config, new CredentialService(), (field) => `<${field}>`, typed);
	}

	beforeEach(() => {
		temp_dir = mkdtempSync(join(tmpdir(), 'orchard-service-check-'));
	});

	afterEach(() => {
		rmSync(temp_dir, {recursive: true, force: true});
	});

	it('reads a field through its config key and ignores one the service lacks', () => {
		const input = createInput(ServiceKind.bitcoin, {password: 'hunter2', macaroon: 'x'});
		expect(input.config.pass).toBe('hunter2');
		expect(input.getValue('password')).toBe('hunter2');
		expect(input.getValue('macaroon')).toBeUndefined();
	});

	it('collects the credentials it was given as secrets', () => {
		expect(createInput(ServiceKind.bitcoin, {user: 'u', password: 'hunter2'}).secrets).toContain('hunter2');
		expect(createInput(ServiceKind.mint, {database: 'postgres://u:hunter2@db/mint'}).secrets).toContain('hunter2');
	});

	it('names the first missing field', () => {
		const input = createInput(ServiceKind.bitcoin, {user: 'u', password: ''});
		expect(() => input.require('user', 'password')).toThrow(
			expect.objectContaining({name: 'ServiceFieldError', message: '<password> is required', fields: ['password']}),
		);
		expect(() => input.require('user')).not.toThrow();
	});

	it('calls what a configured service lacks not configured', () => {
		const input = createInput(ServiceKind.mint, {}, false);
		expect(() => input.requireType()).toThrow('<type> not configured');
		expect(() => input.requireMintDatabase(false)).toThrow('<database> not configured');
		expect(() => input.requireUrl('api', '/v1/info')).toThrow('<api> not configured');
	});

	it.each([
		[undefined, '<type> is required'],
		['knots', 'Invalid <type>: knots'],
	])('refuses the type %p', (type, message) => {
		expect(() => createInput(ServiceKind.bitcoin, {type}).requireType()).toThrow(expect.objectContaining({message, fields: ['type']}));
	});

	it.each(['1', '8332', '65535'])('accepts port %s', (port) => {
		expect(() => createInput(ServiceKind.bitcoin, {host: 'node', port}).requireRpcAddress()).not.toThrow();
	});

	it.each(['0', '65536', '-1', '80.5', 'http', '1e3', ' 80'])('refuses port %p', (port) => {
		expect(() => createInput(ServiceKind.bitcoin, {host: 'node', port}).requireRpcAddress()).toThrow(
			expect.objectContaining({message: '<port> must be a number from 1 to 65535', fields: ['port']}),
		);
	});

	it('refuses a missing host and one that carries credentials', () => {
		expect(() => createInput(ServiceKind.mint, {port: '1'}).requireRpcAddress()).toThrow(
			expect.objectContaining({message: '<host> is required', fields: ['host']}),
		);
		expect(() => createInput(ServiceKind.bitcoin, {host: 'http://u:hunter2@node', port: '1'}).requireRpcAddress()).toThrow(
			expect.objectContaining({message: '<host> must not contain a username or password', fields: ['host']}),
		);
	});

	it('accepts a macaroon and keeps its hex as a secret', () => {
		const file = join(temp_dir, 'admin.macaroon');
		writeFileSync(file, Buffer.from('0201036c6e64', 'hex'));
		const input = createInput(ServiceKind.lightning, {macaroon: file});
		input.requireMacaroon();
		expect(input.secrets).toContain('0201036c6e64');
	});

	it('refuses a file that is not a macaroon without quoting it', () => {
		const file = join(temp_dir, 'passwd');
		writeFileSync(file, 'root:x:0:0');
		expect(() => createInput(ServiceKind.lightning, {macaroon: file}).requireMacaroon()).toThrow(
			expect.objectContaining({message: '<macaroon> must be a .macaroon file or its hex', fields: ['macaroon']}),
		);
	});

	it('ties a credential that cannot be read to its field', () => {
		const file = join(temp_dir, 'missing');
		expect(() => createInput(ServiceKind.lightning, {cert: file}).requireCertificate('cert')).toThrow(
			expect.objectContaining({
				message: `Cannot read <cert> at "${file}" (ENOENT) — check the path and its permissions`,
				fields: ['cert'],
			}),
		);
	});

	it('tells certificates and private keys apart', () => {
		const input = createInput(ServiceKind.lightning, {cert: CERTIFICATE, key: PRIVATE_KEY});
		expect(() => input.requireCertificate('cert')).not.toThrow();
		expect(() => input.requirePrivateKey('key')).not.toThrow();
		expect(() => input.requireCertificate('key')).toThrow('<key> must be a PEM certificate file or its text');
		expect(() => input.requirePrivateKey('cert')).toThrow('<cert> must be a PEM private key file or its text');
	});

	it.each(['http://mint', 'https://mint.example/path'])('accepts the URL %s', (api) => {
		expect(() => createInput(ServiceKind.mint, {api}).requireUrl('api', '/v1/info')).not.toThrow();
	});

	it.each([
		[undefined, '<api> is required'],
		['http://mint:3338?token=hunter2', '<api> must not contain a query string or fragment'],
		['http://mint:3338/#top', '<api> must not contain a query string or fragment'],
		['http://mint:3338?', '<api> must not contain a query string or fragment'],
		['mint.example', '<api> must be an http:// or https:// URL'],
		['http://mint ', '<api> must be an http:// or https:// URL'],
		['file:///etc/passwd', '<api> must be an http:// or https:// URL'],
		['https://u:hunter2@mint', '<api> must not contain a username or password'],
	])('refuses the URL %p', (api, message) => {
		const input = createInput(ServiceKind.mint, {api});
		expect(() => input.requireUrl('api', '/v1/info')).toThrow(expect.objectContaining({message, fields: ['api']}));
	});

	it('requires a mint database that is a URL or an existing file', () => {
		const file = join(temp_dir, 'mint.sqlite3');
		writeFileSync(file, '');
		expect(() => createInput(ServiceKind.mint, {database: file}).requireMintDatabase(false)).not.toThrow();
		expect(() => createInput(ServiceKind.mint, {database: 'postgres://db/mint'}).requireMintDatabase(false)).not.toThrow();
		expect(() => createInput(ServiceKind.mint, {}).requireMintDatabase(false)).toThrow(
			expect.objectContaining({message: '<database> is required', fields: ['database']}),
		);
		expect(() => createInput(ServiceKind.mint, {database: temp_dir}).requireMintDatabase(false)).toThrow(
			expect.objectContaining({message: `<database> file not found at "${temp_dir}".`, fields: ['database']}),
		);
	});

	it('explains Docker paths only for a configured database', () => {
		expect(() => createInput(ServiceKind.mint, {database: '/nope'}, false).requireMintDatabase(true)).toThrow('MINT_DATADIR');
		expect(() => createInput(ServiceKind.mint, {database: '/nope'}).requireMintDatabase(true)).toThrow(
			expect.objectContaining({message: '<database> file not found at "/nope".'}),
		);
	});
});
