/* Core Dependencies */
import {Test, TestingModule} from '@nestjs/testing';
import {expect} from '@jest/globals';
/* Application Dependencies */
import {ServiceKind} from '#server/modules/service-config/enums/service-config.enums';
import {ServiceLifecycleService} from '#server/modules/service-lifecycle/service-lifecycle.service';
/* Local Dependencies */
import type {CashuMintDatabaseService as CashuMintDatabaseServiceType} from './cashumintdb.service.js';
import {ConfigService} from '@nestjs/config';
import {CredentialService} from '#server/modules/credential/credential.service';
import {CredentialError} from '#server/modules/credential/classes/credential-error.class';
import {NutshellService} from '#server/modules/cashu/nutshell/nutshell.service';
import {CdkService} from '#server/modules/cashu/cdk/cdk.service';
import {OrchardErrorCode} from '#server/modules/error/error.types';
import {MintDatabaseType} from './cashumintdb.enums.js';
import {promises as fs_promises} from 'fs';

// Core modules bypass the ESM mock registry, and better-sqlite3 is consumed as a default
// export, so each module is replaced explicitly. fs.promises is deliberately left real —
// its spies work because the core namespace is the shared object.
jest.unstable_mockModule('pg', () => {
	const mock = {Client: jest.fn().mockImplementation(() => ({}))};
	return {...mock, default: mock};
});

jest.unstable_mockModule('better-sqlite3', () => ({
	default: jest.fn().mockImplementation(() => ({
		pragma: jest.fn(),
		backup: jest.fn(),
		close: jest.fn(),
	})),
}));

jest.unstable_mockModule('child_process', () => {
	const mock = {spawn: jest.fn()};
	return {...mock, default: mock};
});

const child_process = (await import('child_process')) as any;
const BetterSqlite3 = ((await import('better-sqlite3')) as any).default;
const {CashuMintDatabaseService} = await import('./cashumintdb.service.js');

describe('CashuMintDatabaseService', () => {
	let cashuMintDatabaseService: CashuMintDatabaseServiceType;
	let configService: jest.Mocked<ConfigService>;
	let credentialService: jest.Mocked<CredentialService>;
	let nutshellService: jest.Mocked<NutshellService>;
	let cdkService: jest.Mocked<CdkService>;
	let serviceLifecycleService: ServiceLifecycleService;

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				CashuMintDatabaseService,
				ServiceLifecycleService,
				{provide: ConfigService, useValue: {get: jest.fn()}},
				{provide: CredentialService, useValue: {loadPemOrPath: jest.fn()}},
				{provide: NutshellService, useValue: {}},
				{provide: CdkService, useValue: {}},
			],
		}).compile();

		cashuMintDatabaseService = module.get(CashuMintDatabaseService);
		configService = module.get(ConfigService);
		credentialService = module.get(CredentialService);
		nutshellService = module.get(NutshellService);
		cdkService = module.get(CdkService);
		serviceLifecycleService = module.get(ServiceLifecycleService);
	});

	it('should be defined', () => {
		expect(cashuMintDatabaseService).toBeDefined();
	});

	describe('restart', () => {
		/** Point the config at a mint type and sqlite file */
		function useMint(type: string | undefined, database: string | undefined): void {
			configService.get.mockImplementation((k: string) => {
				if (k === 'cashu') return {type, database, database_type: 'sqlite'};
				if (k === 'cashu.type') return type;
				if (k === 'cashu.database') return database;
				return undefined as any;
			});
		}

		beforeEach(() => {
			(nutshellService.getBalances as any) = jest.fn().mockResolvedValue(['nutshell']);
			(cdkService.getBalances as any) = jest.fn().mockResolvedValue(['cdk']);
		});

		it('switches cdk to nutshell and opens the new database file', async () => {
			useMint('cdk', '/data/cdk.sqlite');
			await cashuMintDatabaseService.onModuleInit();
			useMint('nutshell', '/data/nutshell.sqlite');
			await serviceLifecycleService.restart(ServiceKind.mint);
			const db = await cashuMintDatabaseService.getMintDatabase();
			expect(BetterSqlite3).toHaveBeenLastCalledWith('/data/nutshell.sqlite', expect.any(Object));
			await expect(cashuMintDatabaseService.getBalances(db)).resolves.toEqual(['nutshell']);
		});

		it('switches nutshell to cdk', async () => {
			useMint('nutshell', '/data/nutshell.sqlite');
			await cashuMintDatabaseService.onModuleInit();
			useMint('cdk', '/data/cdk.sqlite');
			await serviceLifecycleService.restart(ServiceKind.mint);
			await expect(cashuMintDatabaseService.getBalances({} as any)).resolves.toEqual(['cdk']);
		});

		it('is cleanly off once the mint is no longer configured', async () => {
			useMint('cdk', '/data/cdk.sqlite');
			await cashuMintDatabaseService.onModuleInit();
			useMint(undefined, undefined);
			await serviceLifecycleService.restart(ServiceKind.mint);
			await expect(cashuMintDatabaseService.getBalances({} as any)).resolves.toBeUndefined();
			expect(cdkService.getBalances).not.toHaveBeenCalled();
		});
	});

	it('getMintDatabase returns postgres client without connecting', async () => {
		configService.get.mockImplementation((k: string) => {
			if (k === 'cashu.database_type') return 'postgres';
			if (k === 'cashu.database') return 'postgres://user:pass@localhost:5432/db';
			return undefined as any;
		});
		await cashuMintDatabaseService.onModuleInit();
		const db = await cashuMintDatabaseService.getMintDatabase();
		expect(db.type).toBeDefined();
	});

	it('onModuleInit sets type and database from config', async () => {
		configService.get.mockImplementation((k: string) => {
			if (k === 'cashu.type') return 'nutshell';
			if (k === 'cashu.database') return '/tmp/test.db';
			return undefined as any;
		});
		await cashuMintDatabaseService.onModuleInit();
		// Indirectly verify via method dispatch that type/database were set
		(nutshellService.getBalances as any) = jest.fn().mockResolvedValue([{keyset: 'k', balance: 1}]);
		const db = {type: MintDatabaseType.sqlite, database: {}} as any;
		const out = await cashuMintDatabaseService.getBalances(db);
		expect(out[0].balance).toBe(1);
	});

	it('getMintDatabase returns sqlite client with pragma and readonly', async () => {
		configService.get.mockImplementation((k: string) => {
			if (k === 'cashu') return {database_type: 'sqlite'};
			if (k === 'cashu.database') return '/tmp/sqlite.db';
			return undefined as any;
		});
		await cashuMintDatabaseService.onModuleInit();
		const db = await cashuMintDatabaseService.getMintDatabase();
		expect(db.type).toBe(MintDatabaseType.sqlite);
		expect((db as any).database.pragma).toHaveBeenCalledWith('busy_timeout = 5000');
	});

	it('getMintDatabase throws MintDatabaseConnectionError on constructor failure', async () => {
		(BetterSqlite3 as jest.Mock).mockImplementationOnce(() => {
			throw new Error('boom');
		});
		configService.get.mockImplementation((k: string) => {
			if (k === 'cashu') return {database_type: 'sqlite'};
			if (k === 'cashu.database') return '/tmp/sqlite.db';
			return undefined as any;
		});
		await cashuMintDatabaseService.onModuleInit();
		await expect(cashuMintDatabaseService.getMintDatabase()).rejects.toBe(OrchardErrorCode.MintDatabaseConnectionError);
	});

	it('warns when postgres verification is asked for without a CA, and still builds the client', async () => {
		const database = 'postgres://db/mint?sslmode=verify-full';
		configService.get.mockImplementation((k: string) => {
			if (k === 'cashu') return {database_type: 'postgres', database};
			if (k === 'cashu.database') return database;
			return undefined as any;
		});
		const warn_spy = jest.spyOn((cashuMintDatabaseService as any).logger, 'warn').mockImplementation(() => undefined);
		await cashuMintDatabaseService.onModuleInit();
		await expect(cashuMintDatabaseService.getMintDatabase()).resolves.toMatchObject({type: MintDatabaseType.postgres});
		expect(warn_spy).toHaveBeenCalledWith(expect.stringContaining('MINT_DATABASE_CA not provided'));
	});

	it('logs a certificate that cannot be loaded once, as an error, and maps it to MintDatabaseConnectionError', async () => {
		const database = 'postgres://db/mint?sslmode=verify-ca';
		const message = 'Cannot read mint database CA certificate at "/missing/ca.pem" (ENOENT) — check the path and its permissions';
		configService.get.mockImplementation((k: string) => {
			if (k === 'cashu') return {database_type: 'postgres', database, database_ca: '/missing/ca.pem'};
			if (k === 'cashu.database') return database;
			return undefined as any;
		});
		credentialService.loadPemOrPath.mockImplementation(() => {
			throw new CredentialError('mint database CA certificate', message);
		});
		const error_spy = jest.spyOn((cashuMintDatabaseService as any).logger, 'error').mockImplementation(() => undefined);
		await cashuMintDatabaseService.onModuleInit();
		await expect(cashuMintDatabaseService.getMintDatabase()).rejects.toBe(OrchardErrorCode.MintDatabaseConnectionError);
		expect(error_spy.mock.calls).toEqual([[message]]);
	});

	it('logs a failure that is not a credential only at debug', async () => {
		(BetterSqlite3 as jest.Mock).mockImplementationOnce(() => {
			throw new Error('unable to open database file');
		});
		configService.get.mockImplementation((k: string) => {
			if (k === 'cashu') return {database_type: 'sqlite'};
			if (k === 'cashu.database') return '/tmp/sqlite.db';
			return undefined as any;
		});
		const logger = (cashuMintDatabaseService as any).logger;
		const error_spy = jest.spyOn(logger, 'error').mockImplementation(() => undefined);
		const debug_spy = jest.spyOn(logger, 'debug').mockImplementation(() => undefined);
		await cashuMintDatabaseService.onModuleInit();
		await expect(cashuMintDatabaseService.getMintDatabase()).rejects.toBe(OrchardErrorCode.MintDatabaseConnectionError);
		expect(error_spy).not.toHaveBeenCalled();
		expect(debug_spy).toHaveBeenCalledWith(expect.objectContaining({message: 'unable to open database file'}));
	});

	it('delegates by type for balances', async () => {
		(nutshellService.getBalances as any) = jest.fn().mockResolvedValue([{keyset: 'k', balance: 1}]);
		(cdkService.getBalances as any) = jest.fn().mockResolvedValue([{keyset: 'k', balance: 2}]);
		configService.get.mockImplementation((k: string) => (k === 'cashu.type' ? 'nutshell' : 'x'));
		await cashuMintDatabaseService.onModuleInit();
		const out1 = await cashuMintDatabaseService.getBalances({} as any);
		expect(out1[0].balance).toBe(1);
		configService.get.mockImplementation((k: string) => (k === 'cashu.type' ? 'cdk' : 'x'));
		await cashuMintDatabaseService.onModuleInit();
		const out2 = await cashuMintDatabaseService.getBalances({} as any);
		expect(out2[0].balance).toBe(2);
	});

	it('delegates remaining getters to correct services', async () => {
		const client = {} as any;
		const args = {a: 1} as any;
		const nutshell_map: Array<[keyof CashuMintDatabaseServiceType, keyof NutshellService]> = [
			['getBalancesIssued', 'getBalancesIssued'],
			['getBalancesRedeemed', 'getBalancesRedeemed'],
			['getKeysets', 'getKeysets'],
			['listMintQuotes', 'listMintQuotes'],
			['listMeltQuotes', 'listMeltQuotes'],
			['listProofGroups', 'listProofGroups'],
			['countMintQuotes', 'countMintQuotes'],
			['countMeltQuotes', 'countMeltQuotes'],
		];

		// Nutshell
		nutshell_map.forEach(([_svc_method, n_method]) => {
			(nutshellService[n_method as any] as any) = jest.fn().mockResolvedValue('nutshell');
		});
		configService.get.mockImplementation((k: string) => (k === 'cashu.type' ? 'nutshell' : 'x'));
		await cashuMintDatabaseService.onModuleInit();
		for (const [svc_method, n_method] of nutshell_map) {
			const result = await (cashuMintDatabaseService[svc_method as any] as any)(client, args);
			expect(nutshellService[n_method as any]).toHaveBeenCalled();
			expect(result).toBe('nutshell');
		}

		// CDK
		nutshell_map.forEach(([_, n_method]) => {
			(nutshellService[n_method as any] as any) = jest.fn();
		});
		const cdk_map: Array<[keyof CashuMintDatabaseServiceType, keyof CdkService]> = [
			['getBalancesIssued', 'getBalancesIssued'],
			['getBalancesRedeemed', 'getBalancesRedeemed'],
			['getKeysets', 'getKeysets'],
			['listMintQuotes', 'listMintQuotes'],
			['listMeltQuotes', 'listMeltQuotes'],
			['listProofGroups', 'listProofGroups'],
			['countMintQuotes', 'countMintQuotes'],
			['countMeltQuotes', 'countMeltQuotes'],
		];
		cdk_map.forEach(([_, c_method]) => {
			(cdkService[c_method as any] as any) = jest.fn().mockResolvedValue('cdk');
		});
		configService.get.mockImplementation((k: string) => (k === 'cashu.type' ? 'cdk' : 'x'));
		await cashuMintDatabaseService.onModuleInit();
		for (const [svc_method, c_method] of cdk_map) {
			const result = await (cashuMintDatabaseService[svc_method as any] as any)(client, args);
			expect(cdkService[c_method as any]).toHaveBeenCalled();
			expect(result).toBe('cdk');
		}
	});

	describe('backups and restores', () => {
		const data_dir = '/orchard-data';

		beforeEach(() => {
			jest.restoreAllMocks();
			jest.spyOn(fs_promises, 'mkdir').mockResolvedValue(undefined);
			configService.get.mockImplementation((k: string) => (k === 'server.data_dir' ? data_dir : (undefined as any)));
		});

		it('createBackup dispatches by client.type', async () => {
			const spy_sqlite = jest
				.spyOn<any, any>(cashuMintDatabaseService as any, 'createBackupSqlite')
				.mockResolvedValue(Buffer.from('a'));
			const spy_postgres = jest
				.spyOn<any, any>(cashuMintDatabaseService as any, 'createBackupPostgres')
				.mockResolvedValue(Buffer.from('b'));
			const buf1 = await cashuMintDatabaseService.createBackup({type: MintDatabaseType.sqlite, database: {}} as any);
			expect(spy_sqlite).toHaveBeenCalled();
			const buf2 = await cashuMintDatabaseService.createBackup({type: MintDatabaseType.postgres, database: {}} as any);
			expect(spy_postgres).toHaveBeenCalled();
			expect(buf1.equals(Buffer.from('a'))).toBe(true);
			expect(buf2.equals(Buffer.from('b'))).toBe(true);
		});

		it('createBackup sqlite: success and cleanup', async () => {
			const db_instance = new BetterSqlite3();
			(db_instance.backup as jest.Mock).mockResolvedValue(undefined);
			const read_file = jest.spyOn(fs_promises, 'readFile').mockResolvedValue(Buffer.from('ok'));
			const unlink = jest.spyOn(fs_promises, 'unlink').mockResolvedValue(undefined as any);
			const buf = await (cashuMintDatabaseService as any).createBackupSqlite({database: db_instance});
			expect(fs_promises.mkdir).toHaveBeenCalledWith('/orchard-data/tmp', {recursive: true});
			expect(db_instance.backup).toHaveBeenCalledWith('/orchard-data/tmp/sqlite-backup.db');
			expect(read_file).toHaveBeenCalled();
			expect(unlink).toHaveBeenCalled();
			expect(buf.equals(Buffer.from('ok'))).toBe(true);
		});

		it('createBackup sqlite: error path cleans up and rethrows', async () => {
			const db_instance = new BetterSqlite3();
			(db_instance.backup as jest.Mock).mockRejectedValue(new Error('fail'));
			const unlink = jest.spyOn(fs_promises, 'unlink').mockResolvedValue(undefined as any);
			await expect((cashuMintDatabaseService as any).createBackupSqlite({database: db_instance})).rejects.toBeInstanceOf(Error);
			expect(unlink).toHaveBeenCalled();
		});

		it('createBackup postgres: success spawns pg_dump and cleans up', async () => {
			configService.get.mockImplementation((k: string) => {
				if (k === 'cashu.database') return 'postgres://user:pass@localhost:5432/db';
				if (k === 'server.data_dir') return data_dir;
				return undefined as any;
			});
			const _read_file = jest.spyOn(fs_promises, 'readFile').mockResolvedValue(Buffer.from('pg'));
			const unlink = jest.spyOn(fs_promises, 'unlink').mockResolvedValue(undefined as any);
			const spawn_mock = child_process.spawn as unknown as jest.Mock;
			spawn_mock.mockImplementation((): any => {
				return {
					on: (evt: string, cb: (code?: number | Error) => void) => {
						if (evt === 'close') cb(0);
						return undefined;
					},
				};
			});
			const buf = await (cashuMintDatabaseService as any).createBackupPostgres();
			expect(spawn_mock).toHaveBeenCalledWith(
				'pg_dump',
				expect.arrayContaining([
					'--host=localhost',
					'--port=5432',
					'--username=user',
					'--dbname=db',
					'--format=custom',
					'--file=/orchard-data/tmp/postgres-backup.dump',
				]),
				expect.objectContaining({env: expect.objectContaining({PGPASSWORD: 'pass'})}),
			);
			expect(unlink).toHaveBeenCalled();
			expect(buf.equals(Buffer.from('pg'))).toBe(true);
		});

		it('createBackup postgres: non-zero exit throws MintDatabaseBackupError', async () => {
			configService.get.mockImplementation((k: string) => {
				if (k === 'cashu.database') return 'postgres://u:p@h:5432/d';
				if (k === 'server.data_dir') return data_dir;
				return undefined as any;
			});
			jest.spyOn(fs_promises, 'readFile').mockResolvedValue(Buffer.from('pg'));
			const unlink = jest.spyOn(fs_promises, 'unlink').mockResolvedValue(undefined as any);
			(child_process.spawn as unknown as jest.Mock).mockImplementation((): any => {
				return {
					on: (evt: string, cb: (code?: number | Error) => void) => {
						if (evt === 'close') cb(1);
						return undefined;
					},
				};
			});
			await expect((cashuMintDatabaseService as any).createBackupPostgres()).rejects.toBe(OrchardErrorCode.MintDatabaseBackupError);
			expect(unlink).toHaveBeenCalled();
		});

		it('restoreBackup sqlite: success path validates, copies, and cleans up', async () => {
			configService.get.mockImplementation((k: string) => {
				if (k === 'cashu.database') return '/tmp/sqlite.db';
				if (k === 'server.data_dir') return data_dir;
				return undefined as any;
			});
			await cashuMintDatabaseService.onModuleInit();
			jest.spyOn<any, any>(cashuMintDatabaseService as any, 'validateSqliteFile').mockResolvedValue(true);
			jest.spyOn(fs_promises, 'writeFile').mockResolvedValue(undefined as any);
			jest.spyOn(fs_promises, 'unlink').mockResolvedValue(undefined as any);
			const copy_file = jest.spyOn(fs_promises, 'copyFile').mockResolvedValue(undefined as any);
			await (cashuMintDatabaseService as any).restoreBackupSqlite(Buffer.from('data').toString('base64'));
			expect(copy_file).toHaveBeenCalledWith('/orchard-data/tmp/sqlite-restore.db', '/tmp/sqlite.db');
		});

		it('restoreBackup sqlite: invalid file rejects with MintDatabaseRestoreInvalidError', async () => {
			jest.spyOn<any, any>(cashuMintDatabaseService as any, 'validateSqliteFile').mockResolvedValue(false);
			jest.spyOn(fs_promises, 'writeFile').mockResolvedValue(undefined as any);
			const unlink = jest.spyOn(fs_promises, 'unlink').mockResolvedValue(undefined as any);
			await expect((cashuMintDatabaseService as any).restoreBackupSqlite(Buffer.from('data').toString('base64'))).rejects.toBe(
				OrchardErrorCode.MintDatabaseRestoreInvalidError,
			);
			expect(unlink).toHaveBeenCalled();
		});

		it('restoreBackup sqlite: copy error rejects and cleans temp', async () => {
			jest.spyOn<any, any>(cashuMintDatabaseService as any, 'validateSqliteFile').mockResolvedValue(true);
			jest.spyOn(fs_promises, 'writeFile').mockResolvedValue(undefined as any);
			const unlink = jest.spyOn(fs_promises, 'unlink').mockResolvedValue(undefined as any);
			jest.spyOn(fs_promises, 'copyFile').mockRejectedValue(new Error('copy-fail'));
			await expect((cashuMintDatabaseService as any).restoreBackupSqlite(Buffer.from('x').toString('base64'))).rejects.toBeInstanceOf(
				Error,
			);
			expect(unlink).toHaveBeenCalled();
		});

		it('restoreBackup sqlite: write error rejects', async () => {
			jest.spyOn(fs_promises, 'writeFile').mockRejectedValue(new Error('write-fail'));
			await expect((cashuMintDatabaseService as any).restoreBackupSqlite(Buffer.from('x').toString('base64'))).rejects.toBeInstanceOf(
				Error,
			);
		});

		it('restoreBackup dispatches by database_type', async () => {
			const spy_sqlite = jest.spyOn<any, any>(cashuMintDatabaseService as any, 'restoreBackupSqlite').mockResolvedValue(undefined);
			const spy_postgres = jest
				.spyOn<any, any>(cashuMintDatabaseService as any, 'restoreBackupPostgres')
				.mockResolvedValue(undefined);
			configService.get.mockImplementation((k: string) => (k === 'cashu.database_type' ? 'sqlite' : (undefined as any)));
			await cashuMintDatabaseService.restoreBackup('');
			expect(spy_sqlite).toHaveBeenCalled();
			configService.get.mockImplementation((k: string) => (k === 'cashu.database_type' ? 'postgres' : (undefined as any)));
			await cashuMintDatabaseService.restoreBackup('');
			expect(spy_postgres).toHaveBeenCalled();
		});

		/** A pg_restore process that writes stderr, then closes with the exit code or fails to start */
		function mockRestoreProcess(exit: number | Error, stderr = ''): any {
			return {
				stderr: {on: (evt: string, cb: (chunk: Buffer) => void) => evt === 'data' && stderr && cb(Buffer.from(stderr))},
				on: (evt: string, cb: (result: number | Error) => void) => {
					if (evt === 'close' && typeof exit === 'number') cb(exit);
					if (evt === 'error' && exit instanceof Error) cb(exit);
				},
			};
		}

		it('restoreBackup postgres: success runs pg_restore in one transaction and unlinks', async () => {
			configService.get.mockImplementation((k: string) => {
				if (k === 'cashu.database') return 'postgres://u:p@h:5432/d';
				if (k === 'server.data_dir') return data_dir;
				return undefined as any;
			});
			jest.spyOn(fs_promises, 'writeFile').mockResolvedValue(undefined as any);
			const unlink = jest.spyOn(fs_promises, 'unlink').mockResolvedValue(undefined as any);
			const spawn_mock = child_process.spawn as unknown as jest.Mock;
			spawn_mock.mockImplementation(() => mockRestoreProcess(0));
			await (cashuMintDatabaseService as any).restoreBackupPostgres(Buffer.from('PGDMP-archive').toString('base64'));
			expect(spawn_mock).toHaveBeenCalledWith(
				'pg_restore',
				expect.arrayContaining([
					'--host=h',
					'--port=5432',
					'--username=u',
					'--dbname=d',
					'--clean',
					'--if-exists',
					'--no-owner',
					'--single-transaction',
				]),
				expect.objectContaining({env: expect.objectContaining({PGPASSWORD: 'p'})}),
			);
			const args: string[] = spawn_mock.mock.calls.at(-1)![1] as string[];
			expect(args.at(-1)).toMatch(/postgres-restore\.dump$/);
			expect(args.some((arg) => arg.startsWith('--file'))).toBe(false);
			expect(unlink).toHaveBeenCalled();
		});

		it('restoreBackup postgres: failure passes the pg_restore error through', async () => {
			configService.get.mockImplementation((k: string) => {
				if (k === 'cashu.database') return 'postgres://u:p@h:5432/d';
				if (k === 'server.data_dir') return data_dir;
				return undefined as any;
			});
			jest.spyOn(fs_promises, 'writeFile').mockResolvedValue(undefined as any);
			jest.spyOn(fs_promises, 'unlink').mockResolvedValue(undefined as any);
			(child_process.spawn as unknown as jest.Mock).mockImplementation(() =>
				mockRestoreProcess(1, 'pg_restore: error: could not read from input file: end of file\n'),
			);
			await expect(
				(cashuMintDatabaseService as any).restoreBackupPostgres(Buffer.from('PGDMP-archive').toString('base64')),
			).rejects.toEqual({
				code: OrchardErrorCode.MintDatabaseRestoreError,
				details: 'pg_restore: error: could not read from input file: end of file',
			});
		});

		it('restoreBackup postgres: failure without output throws MintDatabaseRestoreError', async () => {
			configService.get.mockImplementation((k: string) => {
				if (k === 'cashu.database') return 'postgres://u:p@h:5432/d';
				if (k === 'server.data_dir') return data_dir;
				return undefined as any;
			});
			jest.spyOn(fs_promises, 'writeFile').mockResolvedValue(undefined as any);
			jest.spyOn(fs_promises, 'unlink').mockResolvedValue(undefined as any);
			(child_process.spawn as unknown as jest.Mock).mockImplementation(() => mockRestoreProcess(1));
			await expect(
				(cashuMintDatabaseService as any).restoreBackupPostgres(Buffer.from('PGDMP-archive').toString('base64')),
			).rejects.toBe(OrchardErrorCode.MintDatabaseRestoreError);
		});

		it('restoreBackup postgres: a pg_restore that fails to start reports why', async () => {
			configService.get.mockImplementation((k: string) => {
				if (k === 'cashu.database') return 'postgres://u:p@h:5432/d';
				if (k === 'server.data_dir') return data_dir;
				return undefined as any;
			});
			jest.spyOn(fs_promises, 'writeFile').mockResolvedValue(undefined as any);
			const unlink = jest.spyOn(fs_promises, 'unlink').mockResolvedValue(undefined as any);
			(child_process.spawn as unknown as jest.Mock).mockImplementation(() =>
				mockRestoreProcess(new Error('spawn pg_restore ENOENT')),
			);
			await expect(
				(cashuMintDatabaseService as any).restoreBackupPostgres(Buffer.from('PGDMP-archive').toString('base64')),
			).rejects.toEqual({code: OrchardErrorCode.MintDatabaseRestoreError, details: 'spawn pg_restore ENOENT'});
			expect(unlink).toHaveBeenCalled();
		});

		it('restoreBackup postgres: refuses a file that is not a pg_dump archive', async () => {
			const write_file = jest.spyOn(fs_promises, 'writeFile').mockResolvedValue(undefined as any);
			const spawn_mock = child_process.spawn as unknown as jest.Mock;
			spawn_mock.mockClear();
			await expect(
				(cashuMintDatabaseService as any).restoreBackupPostgres(Buffer.from('select 1;').toString('base64')),
			).rejects.toEqual({code: OrchardErrorCode.MintDatabaseRestoreInvalidError, details: expect.stringContaining('psql')});
			expect(write_file).not.toHaveBeenCalled();
			expect(spawn_mock).not.toHaveBeenCalled();
		});
	});
});
