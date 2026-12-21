/* Core Dependencies */
import {expect} from '@jest/globals';
/* Application Dependencies */
import {CredentialError} from '#server/modules/credential/classes/credential-error.class';
/* Native Dependencies */
import {MintDatabaseType} from '#server/modules/cashu/mintdb/cashumintdb.enums';

// pg and better-sqlite3 are replaced so no database is opened or connected
jest.unstable_mockModule('pg', () => {
	const mock = {Client: jest.fn().mockImplementation((options: any) => ({options}))};
	return {...mock, default: mock};
});
jest.unstable_mockModule('better-sqlite3', () => ({
	default: jest.fn().mockImplementation(() => ({pragma: jest.fn()})),
}));

const {Client} = (await import('pg')) as any;
const BetterSqlite3 = ((await import('better-sqlite3')) as any).default;
const {createCashuMintDatabase} = await import('./cashumintdb.factory.js');

describe('createCashuMintDatabase', () => {
	const postgres = (database: string, extra: Record<string, any> = {}): any => ({database_type: 'postgres', database, ...extra});
	let credential_service: any;

	beforeEach(() => {
		jest.clearAllMocks();
		credential_service = {loadPemOrPath: jest.fn((value: string) => Buffer.from(value))};
	});

	it('opens an existing sqlite file read-only with a busy timeout', () => {
		const db = createCashuMintDatabase({database_type: 'sqlite', database: '/data/mint.sqlite3'} as any, credential_service);
		expect(BetterSqlite3).toHaveBeenCalledWith('/data/mint.sqlite3', {readonly: true, fileMustExist: true});
		expect(db.type).toBe(MintDatabaseType.sqlite);
		expect((db.database as any).pragma).toHaveBeenCalledWith('busy_timeout = 5000');
	});

	it('throws when the sqlite file cannot be opened', () => {
		BetterSqlite3.mockImplementationOnce(() => {
			throw new Error('unable to open database file');
		});
		expect(() => createCashuMintDatabase({database_type: 'sqlite', database: '/missing'} as any, credential_service)).toThrow(
			'unable to open database file',
		);
	});

	it('builds a postgres client without TLS when the URL does not mention ssl', () => {
		const db = createCashuMintDatabase(postgres('postgres://u:p@db:5432/mint'), credential_service);
		expect(db.type).toBe(MintDatabaseType.postgres);
		expect(Client).toHaveBeenCalledWith({connectionString: 'postgres://u:p@db:5432/mint', ssl: undefined});
	});

	it('limits how long postgres may take to connect when given a time limit', () => {
		createCashuMintDatabase(postgres('postgres://db/mint'), credential_service, 5000);
		expect(Client).toHaveBeenCalledWith({connectionString: 'postgres://db/mint', ssl: undefined, connectionTimeoutMillis: 5000});
	});

	it.each([
		['require', {rejectUnauthorized: false}],
		['prefer', {rejectUnauthorized: false}],
		['unknown', {rejectUnauthorized: false}],
	])('trusts any server certificate under sslmode=%s and strips the mode', (sslmode, ssl) => {
		createCashuMintDatabase(postgres(`postgres://db/mint?application_name=x&sslmode=${sslmode}`), credential_service);
		expect(Client).toHaveBeenCalledWith({connectionString: 'postgres://db/mint?application_name=x', ssl});
	});

	it('leaves sslmode=disable in the URL without TLS config', () => {
		createCashuMintDatabase(postgres('postgres://db/mint?sslmode=disable'), credential_service);
		expect(Client).toHaveBeenCalledWith({connectionString: 'postgres://db/mint?sslmode=disable', ssl: undefined});
	});

	it('verifies against the CA, with the client certificate and key when both are set', () => {
		const config = postgres('postgres://db/mint?sslmode=verify-full', {
			database_ca: '/ca',
			database_cert: '/cert',
			database_key: '/key',
		});
		createCashuMintDatabase(config, credential_service);
		expect(credential_service.loadPemOrPath.mock.calls).toEqual([
			['/ca', 'mint database CA certificate'],
			['/cert', 'mint database client certificate'],
			['/key', 'mint database client key'],
		]);
		expect(Client).toHaveBeenCalledWith({
			connectionString: 'postgres://db/mint',
			ssl: {rejectUnauthorized: true, ca: Buffer.from('/ca'), cert: Buffer.from('/cert'), key: Buffer.from('/key')},
		});
	});

	it('verifies against the CA alone when only one of client certificate and key is set', () => {
		const config = postgres('postgres://db/mint?sslmode=verify-ca', {database_ca: '/ca', database_cert: '/cert'});
		createCashuMintDatabase(config, credential_service);
		expect(Client.mock.calls[0][0].ssl).toEqual({rejectUnauthorized: true, ca: Buffer.from('/ca')});
	});

	it('leaves verification to pg when no CA is set', () => {
		createCashuMintDatabase(postgres('postgres://db/mint?sslmode=verify-full'), credential_service);
		expect(credential_service.loadPemOrPath).not.toHaveBeenCalled();
		expect(Client).toHaveBeenCalledWith({connectionString: 'postgres://db/mint', ssl: true});
	});

	it('throws a certificate that cannot be loaded', () => {
		credential_service.loadPemOrPath.mockImplementation(() => {
			throw new CredentialError('mint database CA certificate', 'Cannot read mint database CA certificate');
		});
		const config = postgres('postgres://db/mint?sslmode=verify-ca', {database_ca: '/ca'});
		expect(() => createCashuMintDatabase(config, credential_service)).toThrow(CredentialError);
		expect(Client).not.toHaveBeenCalled();
	});
});
