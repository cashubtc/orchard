/* Core Dependencies */
import {Test, TestingModule} from '@nestjs/testing';
import {expect} from '@jest/globals';
/* Native Dependencies */
import {CredentialError} from '#server/modules/credential/classes/credential-error.class';
/* Local Dependencies */
import type {CredentialService as CredentialServiceType} from './credential.service.js';

// Core modules bypass the ESM mock registry, and unstable_mockModule has no automock
// equivalent, so the surface the service uses is stubbed explicitly. existsSync must stay
// falsy — the isProbablyPath assertions depend on it.
jest.unstable_mockModule('fs', () => {
	const mock = {existsSync: jest.fn(), readFileSync: jest.fn()};
	return {...mock, default: mock};
});

const fs = (await import('fs')) as any;
const {CredentialService} = await import('./credential.service.js');

describe('CredentialService', () => {
	let credentialService: CredentialServiceType;

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [CredentialService],
		}).compile();

		credentialService = module.get(CredentialService);
	});

	it('should be defined', () => {
		expect(credentialService).toBeDefined();
	});

	afterEach(() => {
		jest.restoreAllMocks();
	});

	it('loadPemOrPath returns undefined when value is missing', () => {
		expect(credentialService.loadPemOrPath(undefined, 'CA certificate')).toBeUndefined();
	});

	it('loadPemOrPath reads from absolute file path', () => {
		(fs.readFileSync as unknown as jest.Mock).mockReturnValue(Buffer.from('pem-data'));
		const buf = credentialService.loadPemOrPath('/tmp/test.pem', 'CA certificate');
		expect(buf?.toString()).toBe('pem-data');
	});

	it('loadPemOrPath supports file:// scheme', () => {
		(fs.readFileSync as unknown as jest.Mock).mockReturnValue(Buffer.from('pem-furl'));
		const buf = credentialService.loadPemOrPath('file:///tmp/test.pem', 'CA certificate');
		expect(buf?.toString()).toBe('pem-furl');
	});

	it('loadPemOrPath decodes base64: prefix', () => {
		const buf = credentialService.loadPemOrPath('base64:ZGF0YQ==', 'CA certificate');
		expect(buf?.toString()).toBe('data');
	});

	it('loadPemOrPath decodes b64: prefix', () => {
		const buf = credentialService.loadPemOrPath('b64:Zg==', 'CA certificate');
		expect(buf?.toString()).toBe('f');
	});

	it('loadPemOrPath returns a buffer even for loosely invalid base64', () => {
		const buf = credentialService.loadPemOrPath('base64:***notb64***', 'CA certificate');
		expect(Buffer.isBuffer(buf)).toBe(true);
		expect(buf.length).toBeGreaterThan(0);
	});

	it('loadPemOrPath handles inline PEM with escaped newlines', () => {
		const pem = '-----BEGIN TEST-----\\nLINE1\\n-----END TEST-----';
		const buf = credentialService.loadPemOrPath(pem, 'CA certificate');
		expect(buf?.toString()).toContain('-----BEGIN TEST-----');
		expect(buf?.toString()).toContain('\nLINE1\n');
	});

	it('loadPemOrPath may treat short base64-like text as utf8', () => {
		const buf = credentialService.loadPemOrPath('ZGF0YQ==', 'CA certificate');
		expect(buf?.toString()).toBe('ZGF0YQ==');
	});

	it('loadPemOrPath returns a buffer for arbitrary text', () => {
		const buf = credentialService.loadPemOrPath('plain-text', 'CA certificate');
		expect(Buffer.isBuffer(buf)).toBe(true);
		expect(buf.length).toBeGreaterThan(0);
	});

	it('loadMacaroonHex returns undefined when value is missing', () => {
		expect(credentialService.loadMacaroonHex(undefined, 'macaroon')).toBeUndefined();
	});

	it('loadMacaroonHex reads from absolute file path and returns hex', () => {
		(fs.readFileSync as unknown as jest.Mock).mockReturnValue(Buffer.from([0x01, 0x02, 0xab]));
		const hex = credentialService.loadMacaroonHex('/tmp/admin.macaroon', 'macaroon');
		expect(hex).toBe('0102ab');
	});

	it('loadMacaroonHex accepts hex: prefix (lowercases)', () => {
		const hex = credentialService.loadMacaroonHex('hex:0ABC', 'macaroon');
		expect(hex).toBe('0abc');
	});

	it('loadMacaroonHex rejects invalid hex: prefix', () => {
		expect(() => credentialService.loadMacaroonHex('hex:xyz', 'macaroon')).toThrow(CredentialError);
	});

	it('loadMacaroonHex decodes base64: prefix to hex', () => {
		// base64 of bytes 00 01 02 -> AAECAw? actually 0x00,0x01,0x02 is 'AAEC'
		const hex = credentialService.loadMacaroonHex('base64:AAEC', 'macaroon');
		expect(hex).toBe('000102');
	});

	it('loadMacaroonHex accepts bare hex (even length)', () => {
		const hex = credentialService.loadMacaroonHex('A1B2', 'macaroon');
		expect(hex).toBe('a1b2');
	});

	it('loadMacaroonHex decodes bare base64', () => {
		const hex = credentialService.loadMacaroonHex('AQID', 'macaroon');
		expect(hex).toBe(Buffer.from('AQID', 'base64').toString('hex'));
	});

	it('loadMacaroonHex refuses an empty macaroon file', () => {
		(fs.readFileSync as unknown as jest.Mock).mockReturnValue(Buffer.alloc(0));
		expect(() => credentialService.loadMacaroonHex('/tmp/admin.macaroon', 'LND macaroon')).toThrow(
			expect.objectContaining({credential: 'LND macaroon', message: 'LND macaroon is empty — check the file or value'}),
		);
	});

	it.each(['b64:', 'base64:', '===='])('loadMacaroonHex refuses %p, which decodes to nothing', (value) => {
		expect(() => credentialService.loadMacaroonHex(value, 'TAPD macaroon')).toThrow(
			expect.objectContaining({credential: 'TAPD macaroon', message: 'TAPD macaroon is empty — check the file or value'}),
		);
	});

	it('readPath throws a CredentialError naming the credential, the path and the reason when the file cannot be read', () => {
		(fs.readFileSync as unknown as jest.Mock).mockImplementation(() => {
			throw Object.assign(new Error('ENOENT: no such file or directory'), {code: 'ENOENT'});
		});
		expect(() => credentialService.loadMacaroonHex('/nonexistent/admin.macaroon', 'LND macaroon')).toThrow(
			'Cannot read LND macaroon at "/nonexistent/admin.macaroon" (ENOENT) — check the path and its permissions',
		);
	});

	it('loadMacaroonHex names the credential for invalid hex: prefix', () => {
		expect(() => credentialService.loadMacaroonHex('hex:xyz', 'LND macaroon')).toThrow(
			expect.objectContaining({
				credential: 'LND macaroon',
				message: 'LND macaroon has a hex: prefix but contains invalid hex characters',
			}),
		);
	});

	it('loadPemOrPath throws a CredentialError for an unreadable file, falling back to the error message without a code', () => {
		(fs.readFileSync as unknown as jest.Mock).mockImplementation(() => {
			throw new Error('is a directory');
		});
		expect(() => credentialService.loadPemOrPath('file:///etc/certs', 'CLN CA certificate')).toThrow(
			expect.objectContaining({credential: 'CLN CA certificate', message: expect.stringContaining('"/etc/certs" (is a directory)')}),
		);
	});
});
