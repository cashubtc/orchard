/* Core Dependencies */
import {Test, TestingModule} from '@nestjs/testing';
import {expect} from '@jest/globals';
import {getRepositoryToken} from '@nestjs/typeorm';
import {ConfigService} from '@nestjs/config';
/* Application Dependencies */
import {FetchService} from '#server/modules/fetch/fetch.service';
import {UserService} from '#server/modules/user/user.service';
import {UserRole} from '#server/modules/user/user.enums';
import {ServiceKind} from '#server/modules/service-config/enums/service-config.enums';
import {ServiceLifecycleService} from '#server/modules/service-lifecycle/service-lifecycle.service';
/* Native Dependencies */
import {CashuWalletProof} from '#server/modules/cashu/wallet/proof/cashuwalletproof.entity';
import {CashuWalletOperation} from '#server/modules/cashu/wallet/saga/cashuwalletoperation.entity';
import {CashuWalletCounter} from '#server/modules/cashu/wallet/saga/cashuwalletcounter.entity';
import {CashuWalletMintQuote} from '#server/modules/cashu/wallet/mintquote/cashuwalletmintquote.entity';
import {CashuWalletSeedService} from '#server/modules/cashu/wallet/seed/cashuwalletseed.service';
import {walletError} from '#server/modules/cashu/wallet/helpers/cashuwalleterror.helpers';
/* Local Dependencies */
import {CashuWalletMintService} from './cashuwalletmint.service.js';
import {CashuWalletMintCacheService} from './cashuwalletmintcache.service.js';
import {CashuWalletMintTransportService} from './cashuwalletminttransport.service.js';
import {CashuWalletMint} from './cashuwalletmint.entity.js';

describe('CashuWalletMintService', () => {
	let service: CashuWalletMintService;
	let transport: CashuWalletMintTransportService;
	let serviceLifecycleService: ServiceLifecycleService;
	let rows: CashuWalletMint[];
	let config: Record<string, string | undefined>;
	let routes: Record<string, (options?: any) => Promise<any>>;

	const ORCHARD_API = 'http://localhost:3338';
	const nuts = {4: {methods: [{method: 'bolt11', unit: 'sat'}], disabled: false}, 5: {methods: [], disabled: false}};
	const orchard_info = {
		name: 'Orchard Test Mint',
		pubkey: '02orchard',
		version: 'cdk',
		contact: [],
		urls: ['https://Mint.Orchard.example/'],
		nuts,
	};
	const cedar_info = {name: 'Cedar Mint', pubkey: '02cedar', version: 'cdk', contact: [], nuts};

	const response = (body: any, status = 200, headers: Record<string, string> = {}) => ({
		ok: status >= 200 && status < 300,
		status,
		text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
		headers: {get: (name: string) => headers[name] ?? null},
	});
	const route = (url: string, respond: (options?: any) => Promise<any>) => (routes[`${url}/v1/info`] = respond);
	const lookedUp = () => fetch_service.fetchWithProxy.mock.calls.map(([url]) => url).filter((url) => !url.startsWith(ORCHARD_API));

	const mint_repository = {
		find: jest.fn(async ({where}: any) => rows.filter((row) => row.user_id === where.user_id)),
		findOne: jest.fn(async ({where}: any) => rows.find((row) => row.id === where.id && row.user_id === where.user_id) ?? null),
		create: jest.fn((data: any) => ({...data})),
		save: jest.fn(async (mint: any) => {
			if (!mint.id) {
				mint.id = `mint-${rows.length + 1}`;
				rows.push(mint);
			}
			return mint;
		}),
		delete: jest.fn(async ({id}: any) => {
			rows = rows.filter((row) => row.id !== id);
		}),
	};
	const cached_infos = new Map<string, {name: string | null; info: string}>();
	const cache_service = {
		getInfos: jest.fn(
			async (urls: string[]) => new Map(urls.filter((url) => cached_infos.has(url)).map((url) => [url, cached_infos.get(url)])),
		),
		getInfo: jest.fn(async (url: string) => (cached_infos.has(url) ? JSON.parse(cached_infos.get(url)!.info) : null)),
		saveInfo: jest.fn(async (url: string, info: {name?: string}) => void cached_infos.set(url, {name: info.name || null, info: '{}'})),
		refreshKeysets: jest.fn().mockResolvedValue(undefined),
	};
	const proof_repository = {count: jest.fn()};
	const operation_repository = {count: jest.fn()};
	const mint_quote_repository = {count: jest.fn(), find: jest.fn(async () => [] as object[]), update: jest.fn()};
	const fetch_service = {
		fetchWithProxy: jest.fn((url: string, options?: any, _public_only?: boolean) =>
			routes[url] ? routes[url](options) : Promise.reject(new Error(`no route for ${url}`)),
		),
	};
	const user_service = {
		getUserById: jest.fn(async (id: string) => ({id, role: id === 'admin-1' ? UserRole.ADMIN : UserRole.MANAGER})),
	};

	beforeEach(async () => {
		jest.clearAllMocks();
		rows = [];
		routes = {};
		cached_infos.clear();
		route(ORCHARD_API, async () => response(orchard_info));
		config = {'cashu.api': ORCHARD_API, 'server.proxy': undefined};
		proof_repository.count.mockResolvedValue(0);
		operation_repository.count.mockResolvedValue(0);
		mint_quote_repository.count.mockResolvedValue(0);

		const module: TestingModule = await Test.createTestingModule({
			providers: [
				CashuWalletMintService,
				CashuWalletMintTransportService,
				ServiceLifecycleService,
				{provide: getRepositoryToken(CashuWalletMint), useValue: mint_repository},
				{provide: getRepositoryToken(CashuWalletProof), useValue: proof_repository},
				{provide: getRepositoryToken(CashuWalletOperation), useValue: operation_repository},
				{provide: getRepositoryToken(CashuWalletCounter), useValue: {}},
				{provide: getRepositoryToken(CashuWalletMintQuote), useValue: mint_quote_repository},
				{provide: CashuWalletSeedService, useValue: {getSeed: jest.fn()}},
				{provide: ConfigService, useValue: {get: jest.fn((key: string) => config[key])}},
				{provide: FetchService, useValue: fetch_service},
				{provide: CashuWalletMintCacheService, useValue: cache_service},
				{provide: UserService, useValue: user_service},
			],
		}).compile();

		service = module.get<CashuWalletMintService>(CashuWalletMintService);
		transport = module.get(CashuWalletMintTransportService);
		serviceLifecycleService = module.get(ServiceLifecycleService);
	});

	describe('restart', () => {
		const NEW_API = 'http://localhost:4448';
		const new_info = {...orchard_info, pubkey: '02new', urls: ['https://new.orchard.example']};

		it('drops the old Orchard identity and learns the new mint from current config', async () => {
			await expect(service.getOrchardIdentity()).resolves.toMatchObject({pubkey: '02orchard', api_url: ORCHARD_API});
			route(NEW_API, async () => response(new_info));
			config['cashu.api'] = NEW_API;
			await serviceLifecycleService.restart(ServiceKind.mint);
			await expect(service.getOrchardIdentity()).resolves.toEqual({
				pubkey: '02new',
				urls: ['https://new.orchard.example'],
				api_url: NEW_API,
			});
		});

		it('discards a lookup of the old mint that lands after the restart', async () => {
			let answer: () => void = () => undefined;
			route(ORCHARD_API, () => new Promise((resolve) => (answer = () => resolve(response(orchard_info)))));
			const stale_lookup = service.getOrchardIdentity();
			route(NEW_API, async () => response(new_info));
			config['cashu.api'] = NEW_API;
			await serviceLifecycleService.restart(ServiceKind.mint);
			answer();
			await expect(stale_lookup).resolves.toBeNull();
			await expect(service.getOrchardIdentity()).resolves.toMatchObject({pubkey: '02new', api_url: NEW_API});
		});

		it('returns nothing from a cached read of the old mint that lands after the restart', async () => {
			let answer_cache: () => void = () => undefined;
			let answer_lookup: () => void = () => undefined;
			cache_service.getInfo.mockImplementationOnce(() => new Promise((resolve) => (answer_cache = () => resolve(orchard_info))));
			route(ORCHARD_API, () => new Promise((resolve) => (answer_lookup = () => resolve(response(orchard_info)))));
			const stale_read = service.getOrchardIdentity();
			route(NEW_API, async () => response(new_info));
			config['cashu.api'] = NEW_API;
			await serviceLifecycleService.restart(ServiceKind.mint);
			answer_cache();
			answer_lookup();
			await expect(stale_read).resolves.toBeNull();
			await expect(service.getOrchardIdentity()).resolves.toMatchObject({pubkey: '02new', api_url: NEW_API});
		});

		it('keeps a probe and a lookup of a mint replaced behind the same MINT_API from reviving it', async () => {
			const replaced_info = {...orchard_info, pubkey: '02replaced'};
			await service.listMints('user-1');
			const pending: (() => void)[] = [];
			route(ORCHARD_API, () => new Promise((resolve) => pending.push(() => resolve(response(orchard_info)))));
			const probe = service.checkMints('user-1');
			service.onMintUrlsUpdated();
			for (let i = 0; i < 20 && pending.length < 2; i++) await new Promise((resolve) => setImmediate(resolve));
			expect(pending).toHaveLength(2);

			route(ORCHARD_API, async () => response(replaced_info));
			await serviceLifecycleService.restart(ServiceKind.mint);
			await expect(service.getOrchardMint('user-1')).resolves.toBeDefined();
			const saves_before = cache_service.saveInfo.mock.calls.length;
			pending.forEach((answer) => answer());
			await probe;

			expect(cache_service.saveInfo.mock.calls.slice(saves_before)).toEqual([]);
			await expect(service.getOrchardIdentity()).resolves.toMatchObject({pubkey: '02replaced', api_url: ORCHARD_API});
		});

		it('knows no Orchard mint once the mint is no longer configured', async () => {
			await service.getOrchardIdentity();
			config['cashu.api'] = undefined;
			await serviceLifecycleService.restart(ServiceKind.mint);
			await expect(service.getOrchardIdentity()).resolves.toBeNull();
		});
	});

	describe('listMints', () => {
		it('adds the Orchard mint once, with its public URLs, and flags it', async () => {
			const first = await service.listMints('user-1');
			await service.listMints('user-1');
			expect(rows).toHaveLength(1);
			expect(first[0]).toMatchObject({pubkey: '02orchard', urls: ['https://mint.orchard.example'], is_orchard: true});
		});

		it('knows an Orchard mint without a pubkey by MINT_API, listing only the URLs it publishes', async () => {
			route(ORCHARD_API, async () => response({...orchard_info, pubkey: undefined, urls: []}));
			const [mint] = await service.listMints('user-1');
			await service.listMints('user-1');
			expect(mint).toMatchObject({urls: [], is_orchard: true});
			expect(rows).toHaveLength(1);
			expect(rows[0].urls).toEqual([ORCHARD_API]);

			route(ORCHARD_API, async () => response({...orchard_info, pubkey: undefined, urls: ['https://new.orchard.example']}));
			await service.checkMints('user-1');
			expect(await service.listMints('user-1')).toMatchObject([{urls: ['https://new.orchard.example'], is_orchard: true}]);
			expect(rows).toHaveLength(1);
		});

		it('lists the URLs the Orchard mint publishes as of its last status check', async () => {
			await service.listMints('user-1');
			route(ORCHARD_API, async () => response({...orchard_info, urls: ['https://new.orchard.example']}));
			await service.checkMints('user-1');
			const [mint] = await service.listMints('user-1');
			expect(mint).toMatchObject({urls: ['https://new.orchard.example'], is_orchard: true});
			expect(rows).toHaveLength(1);
		});

		it('lists without the Orchard mint while it is unreachable, and retries after 30s', async () => {
			const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
			route(ORCHARD_API, () => Promise.reject(new Error('ECONNREFUSED')));
			expect(await service.listMints('user-1')).toEqual([]);
			route(ORCHARD_API, async () => response(orchard_info));
			expect(await service.listMints('user-1')).toEqual([]);
			now.mockReturnValue(1_030_001);
			expect(await service.listMints('user-1')).toHaveLength(1);
			now.mockRestore();
		});

		it('flags the Orchard mint from its cached identity without waiting on an unresponsive mint', async () => {
			rows = [
				{
					id: 'mint-1',
					user_id: 'user-1',
					pubkey: '02orchard',
					urls: ['https://mint.orchard.example'],
					created_at: 0,
				} as CashuWalletMint,
			];
			cached_infos.set(ORCHARD_API, {name: orchard_info.name, info: JSON.stringify(orchard_info)});
			route(ORCHARD_API, () => new Promise(() => {}));
			const [mint] = await service.listMints('user-1');
			expect(mint).toMatchObject({id: 'mint-1', is_orchard: true});
		});

		it('only adds the Orchard mint once its live identity is known', async () => {
			cached_infos.set(ORCHARD_API, {name: orchard_info.name, info: JSON.stringify(orchard_info)});
			route(ORCHARD_API, () => new Promise(() => {}));
			expect(await service.listMints('user-1')).toEqual([]);
			expect(rows).toHaveLength(0);
		});

		it('reads the cached Orchard identity once while the mint stays unreachable', async () => {
			cached_infos.set(ORCHARD_API, {name: orchard_info.name, info: JSON.stringify(orchard_info)});
			route(ORCHARD_API, () => Promise.reject(new Error('ECONNREFUSED')));
			await service.listMints('user-1');
			await service.listMints('user-1');
			expect(cache_service.getInfo).toHaveBeenCalledTimes(1);
		});
	});

	describe('getOrchardMint', () => {
		it('refuses on a cached identity alone, without adding the mint', async () => {
			cached_infos.set(ORCHARD_API, {name: orchard_info.name, info: JSON.stringify(orchard_info)});
			route(ORCHARD_API, () => Promise.reject(new Error('ECONNREFUSED')));
			const refusal = {details: expect.stringContaining('not responding')};
			await expect(service.getOrchardMint('user-1')).rejects.toMatchObject(refusal);
			await expect(service.addMint('user-1', 'https://mint.orchard.example')).rejects.toMatchObject(refusal);
			expect(rows).toHaveLength(0);
		});

		it('recognizes the Orchard mint by pubkey after its URLs change', async () => {
			rows = [
				{id: 'mint-1', user_id: 'user-1', pubkey: '02orchard', urls: ['https://old.example'], created_at: 0} as CashuWalletMint,
			];
			const mints = await service.listMints('user-1');
			expect(mints).toHaveLength(1);
			expect(mints[0].is_orchard).toBe(true);
		});

		it('falls back to URL recognition when the Orchard mint publishes no pubkey', async () => {
			route(ORCHARD_API, async () => response({...orchard_info, pubkey: undefined}));
			rows = [
				{id: 'mint-1', user_id: 'user-1', pubkey: null, urls: ['https://mint.orchard.example'], created_at: 0} as CashuWalletMint,
			];
			const mints = await service.listMints('user-1');
			expect(mints).toHaveLength(1);
			expect(mints[0].is_orchard).toBe(true);
		});

		it('joins the cached info of the URL each mint is reached at', async () => {
			await service.listMints('user-1');
			cached_infos.set(ORCHARD_API, {name: 'Orchard Test Mint', info: '{"name":"x"}'});
			const [mint] = await service.listMints('user-1');
			expect(cache_service.getInfos).toHaveBeenCalledWith([ORCHARD_API]);
			expect(mint).toMatchObject({name: 'Orchard Test Mint', info: '{"name":"x"}'});
		});

		it('skips the Orchard mint when none is configured', async () => {
			config['cashu.api'] = undefined;
			expect(await service.listMints('user-1')).toEqual([]);
			expect(fetch_service.fetchWithProxy).not.toHaveBeenCalled();
		});
	});

	describe('getTokenUrl', () => {
		it("puts the Orchard mint's public URL in tokens, not MINT_API", async () => {
			const {id} = await service.getOrchardMint('user-1');
			expect(await service.getTokenUrl('user-1', id)).toBe('https://mint.orchard.example');
		});

		it('refuses the Orchard mint while it publishes no URL', async () => {
			route(ORCHARD_API, async () => response({...orchard_info, urls: []}));
			const {id} = await service.getOrchardMint('user-1');
			await expect(service.getTokenUrl('user-1', id)).rejects.toEqual(
				walletError('Orchard mint has no public URL; add one in Mint Info'),
			);
		});

		it('carries the URLs the Orchard mint publishes once it changes them, and none it removed', async () => {
			route(ORCHARD_API, async () => response({...orchard_info, urls: []}));
			const {id} = await service.getOrchardMint('user-1');
			route(ORCHARD_API, async () => response({...orchard_info, urls: ['https://new.orchard.example']}));
			service.onMintUrlsUpdated();
			expect(await service.getTokenUrl('user-1', id)).toBe('https://new.orchard.example');
			route(ORCHARD_API, async () => response({...orchard_info, urls: ['https://other.orchard.example']}));
			service.onMintUrlsUpdated();
			expect(await service.getTokenUrl('user-1', id)).toBe('https://other.orchard.example');
		});

		it('asks the Orchard mint nothing for a send until it changes its URLs', async () => {
			const {id} = await service.getOrchardMint('user-1');
			const asked = () => fetch_service.fetchWithProxy.mock.calls.filter(([url]) => url.startsWith(ORCHARD_API)).length;
			const before = asked();
			await service.getTokenUrl('user-1', id);
			await service.getTokenUrl('user-1', id);
			expect(asked()).toBe(before);
		});

		it('keeps the URLs the Orchard mint last published while it cannot be reached', async () => {
			const {id} = await service.getOrchardMint('user-1');
			route(ORCHARD_API, () => Promise.reject(new Error('ECONNREFUSED')));
			service.onMintUrlsUpdated();
			expect(await service.getTokenUrl('user-1', id)).toBe('https://mint.orchard.example');
		});

		it("uses another mint's first URL, only in its own wallet", async () => {
			route('https://203.0.113.10', async () => response(cedar_info));
			const {id} = await service.addMint('user-1', 'https://203.0.113.10');
			expect(await service.getTokenUrl('user-1', id)).toBe('https://203.0.113.10');
			await expect(service.getTokenUrl('user-2', id)).rejects.toEqual(walletError('Mint not found in this wallet'));
		});
	});

	describe('allowsSocket', () => {
		it("allows the Orchard mint's socket, and another mint's only where its requests may go", async () => {
			const {id: orchard_id} = await service.getOrchardMint('user-1');
			route('https://203.0.113.10', async () => response(cedar_info));
			const {id: cedar_id} = await service.addMint('user-1', 'https://203.0.113.10');
			rows.push({
				id: 'mint-lan',
				user_id: 'user-1',
				pubkey: null,
				urls: ['http://192.168.1.20:3338'],
				created_at: 0,
			} as CashuWalletMint);

			expect(await service.allowsSocket('user-1', orchard_id)).toBe(true);
			expect(await service.allowsSocket('user-1', cedar_id)).toBe(true);
			expect(await service.allowsSocket('user-1', 'mint-lan')).toBe(false);
			await expect(service.allowsSocket('user-2', cedar_id)).rejects.toEqual(walletError('Mint not found in this wallet'));
		});
	});

	describe('addMint', () => {
		it.each([
			['its public URL', 'https://mint.orchard.example/'],
			['its internal MINT_API URL', ORCHARD_API],
		])('returns the Orchard mint for %s without looking the URL up', async (_label, url) => {
			const mint = await service.addMint('user-1', url);
			expect(mint).toMatchObject({is_orchard: true, urls: ['https://mint.orchard.example']});
			expect(lookedUp()).toEqual([]);
		});

		it("refuses a URL claiming the Orchard mint's pubkey that the mint doesn't publish", async () => {
			route('https://203.0.113.20', async () => response({...cedar_info, pubkey: '02orchard'}));
			await expect(service.addMint('user-1', 'https://203.0.113.20')).rejects.toMatchObject({
				details: expect.stringContaining('claims to be your Orchard mint'),
			});
		});

		it('looks up a public mint through the transport with a timeout, size cap, no redirects and only public addresses', async () => {
			route('https://203.0.113.10', async () => response(cedar_info));
			const mint = await service.addMint('user-1', 'https://203.0.113.10/');
			expect(fetch_service.fetchWithProxy).toHaveBeenCalledWith(
				'https://203.0.113.10/v1/info',
				expect.objectContaining({method: 'GET', redirect: 'manual', signal: expect.any(AbortSignal), size: 262144}),
				true,
			);
			expect(mint).toMatchObject({name: 'Cedar Mint', pubkey: '02cedar', urls: ['https://203.0.113.10'], is_orchard: false});
		});

		it('adds a second URL to the mint with the same pubkey', async () => {
			route('https://203.0.113.10', async () => response(cedar_info));
			route('https://203.0.113.11', async () => response(cedar_info));
			await service.addMint('user-1', 'https://203.0.113.10');
			const mint = await service.addMint('user-1', 'https://203.0.113.11');
			expect(mint.urls).toEqual(['https://203.0.113.10', 'https://203.0.113.11']);
			expect(rows.filter((row) => row.pubkey === '02cedar')).toHaveLength(1);
		});

		it('adds what a lookup found without asking the mint again, following its redirect', async () => {
			route('http://203.0.113.10', async () => response('', 301, {location: 'https://203.0.113.11/v1/info'}));
			route('https://203.0.113.11', async () => response(cedar_info));
			await service.lookupMint('user-1', 'http://203.0.113.10');
			const mint = await service.addMint('user-1', 'http://203.0.113.10');
			expect(mint).toMatchObject({name: 'Cedar Mint', urls: ['https://203.0.113.11']});
			expect(lookedUp()).toEqual(['http://203.0.113.10/v1/info', 'https://203.0.113.11/v1/info']);
			expect(await service.addMint('user-1', 'https://203.0.113.11')).toMatchObject({id: mint.id, urls: ['https://203.0.113.11']});
			expect(lookedUp()).toHaveLength(2);
		});

		it('adds a public mint served over plain http', async () => {
			route('http://203.0.113.10', async () => response(cedar_info));
			await expect(service.addMint('user-1', 'http://203.0.113.10')).resolves.toMatchObject({urls: ['http://203.0.113.10']});
		});

		it.each([['http://127.0.0.1:3338'], ['https://10.0.0.5'], ['http://mint.lan:3338']])(
			'adds a mint on a local address for an admin: %s',
			async (url) => {
				route(url, async () => response(cedar_info));
				await expect(service.addMint('user-1', url, true)).resolves.toMatchObject({urls: [url]});
			},
		);

		it.each([
			['https://10.0.0.5', 'only an admin can add mints on local addresses'],
			['https://[::1]', 'private/reserved'],
			['https://[::ffff:192.168.1.1]', 'private/reserved'],
			['https://localhost', 'localhost'],
			['http://abcdefghijklmnop.onion', 'need a Tor proxy'],
			['ftp://203.0.113.10', 'Invalid mint URL'],
		])('refuses %s', async (url, message) => {
			await expect(service.addMint('user-1', url)).rejects.toMatchObject({details: expect.stringContaining(message)});
			expect(lookedUp()).toEqual([]);
		});

		it('allows onion mints when a Tor proxy is configured', async () => {
			config['server.proxy'] = 'socks5h://127.0.0.1:9050';
			route('http://abcdefghijklmnop.onion', async () => response(cedar_info));
			await expect(service.addMint('user-1', 'http://abcdefghijklmnop.onion')).resolves.toMatchObject({name: 'Cedar Mint'});
		});

		it.each([
			['a network failure', () => Promise.reject(new Error('socket hang up')), 'socket hang up'],
			['a NUT error', async () => response({code: 20003, detail: 'Minting is disabled'}, 400), 'Minting is disabled'],
			['rate limiting', async () => response('', 429, {'Retry-After': '5'}), '429 Too Many Requests'],
			['an HTTP error', async () => response('', 404), 'HTTP 404'],
			['invalid info', async () => response({hello: 'world'}), 'Invalid response from mint'],
		])('explains a failed lookup: %s', async (_label, respond, message) => {
			route('https://203.0.113.10', respond);
			await expect(service.addMint('user-1', 'https://203.0.113.10')).rejects.toMatchObject({
				details: expect.stringContaining(message),
			});
		});
	});

	describe('lookupMint', () => {
		it.each([
			['its public URL', 'https://mint.orchard.example/'],
			['its internal MINT_API URL', ORCHARD_API],
		])('matches the Orchard mint by %s without looking the URL up', async (_label, url) => {
			const lookup = await service.lookupMint('user-1', url);
			expect(lookup).toMatchObject({info: null, match: 'URL', mint_id: rows[0].id});
			expect(lookedUp()).toEqual([]);
		});

		it('matches a URL already in the wallet without contacting the mint', async () => {
			rows = [{id: 'cedar', user_id: 'user-1', pubkey: '02cedar', urls: ['https://203.0.113.10']} as CashuWalletMint];
			expect(await service.lookupMint('user-1', 'https://203.0.113.10/')).toEqual({
				url: 'https://203.0.113.10',
				info: null,
				latency_ms: null,
				time_offset: null,
				match: 'URL',
				mint_id: 'cedar',
			});
			expect(lookedUp()).toEqual([]);
		});

		it("returns a new mint's info, round trip and clock offset without saving it", async () => {
			const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000_000);
			route('https://203.0.113.10', async () => response({...cedar_info, motd: 'Maintenance Sunday', time: 1_000_180}));
			const lookup = await service.lookupMint('user-1', 'https://203.0.113.10');
			expect(lookup).toMatchObject({url: 'https://203.0.113.10', latency_ms: 0, time_offset: 180, match: null, mint_id: null});
			expect(JSON.parse(lookup.info!)).toMatchObject({name: 'Cedar Mint', motd: 'Maintenance Sunday'});
			expect(cache_service.saveInfo).not.toHaveBeenCalledWith('https://203.0.113.10', expect.anything());
			now.mockRestore();
		});

		it('looks up https when no scheme is given', async () => {
			route('https://203.0.113.10', async () => response(cedar_info));
			expect(await service.lookupMint('user-1', ' 203.0.113.10 ')).toMatchObject({url: 'https://203.0.113.10'});
		});

		it('refuses a mint whose info leaves out NUT-04, saying so', async () => {
			route('https://203.0.113.10', async () => response({...cedar_info, nuts: {5: nuts[5]}}));
			await expect(service.lookupMint('user-1', 'https://203.0.113.10')).rejects.toMatchObject({
				details: "Mint at https://203.0.113.10 could not be looked up: Mint info doesn't list NUT-04",
			});
		});

		it('follows a redirect to the mint behind it, known by the first URL it publishes once that URL answers as the same mint', async () => {
			const published = {...cedar_info, urls: ['https://203.0.113.14/', 'http://cedar.onion']};
			route('http://203.0.113.10', async () => response('', 301, {location: 'https://203.0.113.11/v1/info'}));
			route('https://203.0.113.11', async () => response(published));
			route('https://203.0.113.14', async () => response(published));
			const lookup = await service.lookupMint('user-1', 'http://203.0.113.10');
			expect(lookup).toMatchObject({url: 'https://203.0.113.14', match: null});
			expect(JSON.parse(lookup.info!)).toMatchObject({name: 'Cedar Mint'});
		});

		it('keeps where the redirects ended when the URL the mint publishes is another mint or unreachable', async () => {
			route('http://203.0.113.10', async () => response('', 301, {location: 'https://203.0.113.11/v1/info'}));
			route('https://203.0.113.11', async () => response({...cedar_info, urls: ['https://203.0.113.15']}));
			route('https://203.0.113.15', async () => response({...cedar_info, name: 'Kelp Mint', pubkey: '02kelp'}));
			expect(await service.lookupMint('user-1', 'http://203.0.113.10')).toMatchObject({url: 'https://203.0.113.11'});

			route('http://203.0.113.12', async () => response('', 301, {location: 'https://203.0.113.13/v1/info'}));
			route('https://203.0.113.13', async () => response({...cedar_info, urls: ['https://203.0.113.16']}));
			const lookup = await service.lookupMint('user-1', 'http://203.0.113.12');
			expect(lookup).toMatchObject({url: 'https://203.0.113.13'});
			expect(JSON.parse(lookup.info!)).toMatchObject({name: 'Cedar Mint'});
			expect(lookedUp()).toEqual(expect.arrayContaining(['https://203.0.113.15/v1/info', 'https://203.0.113.16/v1/info']));
		});

		it('keeps where the redirects ended when the mint publishes no URLs, and matches it against the wallet', async () => {
			route('https://203.0.113.10', async () => response(cedar_info));
			route('http://203.0.113.10', async () => response('', 302, {location: 'https://203.0.113.10/v1/info'}));
			expect(await service.lookupMint('user-1', 'http://203.0.113.10')).toMatchObject({url: 'https://203.0.113.10'});

			rows = [{id: 'cedar', user_id: 'user-1', pubkey: '02cedar', urls: ['https://203.0.113.10']} as CashuWalletMint];
			expect(await service.lookupMint('user-2', 'http://203.0.113.10')).toMatchObject({match: null});
			expect(await service.lookupMint('user-1', 'http://203.0.113.10')).toMatchObject({
				url: 'https://203.0.113.10',
				match: 'URL',
				mint_id: 'cedar',
			});
		});

		it('refuses a redirect to a local address unless an admin is looking, and gives up after three redirects', async () => {
			route('https://203.0.113.10', async () => response('', 301, {location: 'http://10.0.0.5/v1/info'}));
			route('http://10.0.0.5', async () => response(cedar_info));
			await expect(service.lookupMint('user-1', 'https://203.0.113.10')).rejects.toMatchObject({
				details: expect.stringContaining('only an admin can add mints on local addresses'),
			});
			await expect(service.lookupMint('user-1', 'https://203.0.113.10', true)).resolves.toMatchObject({url: 'http://10.0.0.5'});
			route('https://203.0.113.20', async () => response('', 301, {location: 'https://203.0.113.21/v1/info'}));
			route('https://203.0.113.21', async () => response('', 301, {location: 'https://203.0.113.20/v1/info'}));
			await expect(service.lookupMint('user-1', 'https://203.0.113.20')).rejects.toMatchObject({
				details: "Couldn't reach https://203.0.113.21/v1/info: redirects to https://203.0.113.20/v1/info",
			});
		});

		it('leaves the offset unknown when the mint sends no time', async () => {
			route('https://203.0.113.10', async () => response(cedar_info));
			expect((await service.lookupMint('user-1', 'https://203.0.113.10')).time_offset).toBeNull();
		});

		it('matches a wallet mint with the same pubkey at another URL', async () => {
			rows = [{id: 'cedar', user_id: 'user-1', pubkey: '02cedar', urls: ['https://203.0.113.10']} as CashuWalletMint];
			route('https://203.0.113.11', async () => response(cedar_info));
			expect(await service.lookupMint('user-1', 'https://203.0.113.11')).toMatchObject({match: 'PUBKEY', mint_id: 'cedar'});
		});

		it("refuses a URL claiming the Orchard mint's pubkey", async () => {
			route('https://203.0.113.20', async () => response({...cedar_info, pubkey: '02orchard'}));
			await expect(service.lookupMint('user-1', 'https://203.0.113.20')).rejects.toMatchObject({
				details: expect.stringContaining('claims to be your Orchard mint'),
			});
		});

		it('looks up a mint on a local address for an admin only, without contacting it otherwise', async () => {
			route('http://192.168.1.20:3338', async () => response(cedar_info));
			await expect(service.lookupMint('user-1', 'http://192.168.1.20:3338')).rejects.toMatchObject({
				details: expect.stringContaining('private/reserved'),
			});
			expect(lookedUp()).toEqual([]);
			expect(await service.lookupMint('user-1', 'http://192.168.1.20:3338', true)).toMatchObject({url: 'http://192.168.1.20:3338'});
		});

		it('shares a lookup for 60s, and explains one that failed', async () => {
			const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
			route('https://203.0.113.10', async () => response(cedar_info));
			const lookups = () => lookedUp().filter((url) => url === 'https://203.0.113.10/v1/info').length;
			await service.lookupMint('user-1', 'https://203.0.113.10');
			await service.lookupMint('user-2', 'https://203.0.113.10');
			expect(lookups()).toBe(1);
			now.mockReturnValue(1_060_001);
			route('https://203.0.113.10', () => Promise.reject(new Error('socket hang up')));
			await expect(service.lookupMint('user-1', 'https://203.0.113.10')).rejects.toMatchObject({
				details: expect.stringContaining('socket hang up'),
			});
			now.mockRestore();
		});

		it('drops expired lookups as new ones are stored', async () => {
			const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
			route('https://203.0.113.10', async () => response(cedar_info));
			route('https://203.0.113.11', async () => response(cedar_info));
			const stored = () => [...(service as any).lookups.keys()];
			await service.lookupMint('user-1', 'https://203.0.113.10');
			now.mockReturnValue(1_060_001);
			await service.lookupMint('user-1', 'https://203.0.113.11');
			expect(stored()).toEqual(['false:https://203.0.113.11']);
			now.mockRestore();
		});
	});

	describe('checkMints', () => {
		const addRow = (id: string, url: string) => rows.push({id, user_id: 'user-1', pubkey: `02${id}`, urls: [url]} as CashuWalletMint);

		it('reports each mint online or offline with the reason, checking them all', async () => {
			route('https://203.0.113.10', async () => response(cedar_info));
			const refused = Object.assign(new Error('request to https://203.0.113.11/v1/info failed, reason: '), {code: 'ECONNREFUSED'});
			route('https://203.0.113.11', () => Promise.reject(refused));
			addRow('cedar', 'https://203.0.113.10');
			addRow('kelp', 'https://203.0.113.11');
			addRow('lan', 'http://10.0.0.9');
			route('http://10.0.0.9', async () => response(cedar_info));

			expect(await service.checkMints('user-1')).toMatchObject([
				{mint_id: 'cedar', online: true, latency_ms: expect.any(Number), error: null},
				{mint_id: 'kelp', online: false, latency_ms: null, error: 'https://203.0.113.11/v1/info: ECONNREFUSED'},
				{mint_id: 'lan', online: false, error: expect.stringContaining('only an admin can add mints on local addresses')},
				{online: true},
			]);
		});

		it('checks only the mint asked about', async () => {
			route('https://203.0.113.10', async () => response(cedar_info));
			route('https://203.0.113.11', async () => response(cedar_info));
			addRow('cedar', 'https://203.0.113.10');
			addRow('kelp', 'https://203.0.113.11');

			expect(await service.checkMints('user-1', 'kelp')).toMatchObject([{mint_id: 'kelp', online: true}]);
			expect(lookedUp()).toEqual(['https://203.0.113.11/v1/info']);
		});

		it('shares a status for 60s, saving fresh info and refreshing keysets only when the mint answers', async () => {
			const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
			route('https://203.0.113.10', async () => response(cedar_info));
			route('https://203.0.113.11', () => Promise.reject(new Error('socket hang up')));
			addRow('cedar', 'https://203.0.113.10');
			addRow('kelp', 'https://203.0.113.11');
			const cedarChecks = () => lookedUp().filter((url) => url === 'https://203.0.113.10/v1/info').length;

			await service.checkMints('user-1');
			await service.checkMints('user-1');
			expect(cedarChecks()).toBe(1);
			expect(cache_service.saveInfo).toHaveBeenCalledWith('https://203.0.113.10', expect.objectContaining({name: 'Cedar Mint'}));
			expect(cache_service.saveInfo).not.toHaveBeenCalledWith('https://203.0.113.11', expect.anything());
			expect(cache_service.refreshKeysets).toHaveBeenCalledWith(expect.objectContaining({mintUrl: 'https://203.0.113.10'}));
			expect(cache_service.refreshKeysets).not.toHaveBeenCalledWith(expect.objectContaining({mintUrl: 'https://203.0.113.11'}));

			now.mockReturnValue(1_060_001);
			await service.checkMints('user-1');
			expect(cedarChecks()).toBe(2);
			now.mockRestore();
		});

		it('refreshes a shared status at most every 5s, sharing the fresh one, and only in its own wallet', async () => {
			const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
			route('https://203.0.113.10', async () => response(cedar_info));
			addRow('cedar', 'https://203.0.113.10');
			const cedarChecks = () => lookedUp().filter((url) => url === 'https://203.0.113.10/v1/info').length;

			await service.checkMints('user-1', 'cedar');
			await Promise.all([service.refreshMint('user-1', 'cedar'), service.refreshMint('user-1', 'cedar')]);
			expect(cedarChecks()).toBe(1);

			now.mockReturnValue(1_005_000);
			expect(await service.refreshMint('user-1', 'cedar')).toMatchObject({mint_id: 'cedar', online: true});
			expect(cedarChecks()).toBe(2);
			await service.checkMints('user-1', 'cedar');
			expect(cedarChecks()).toBe(2);
			await expect(service.refreshMint('user-2', 'cedar')).rejects.toMatchObject({details: 'Mint not found in this wallet'});
			now.mockRestore();
		});
	});

	describe('getMint', () => {
		it('reaches the Orchard mint through MINT_API', async () => {
			const [orchard] = await service.listMints('user-1');
			expect((await service.getMint(orchard)).mintUrl).toBe(ORCHARD_API);
		});

		it('refuses an onion mint without the Tor proxy before sending anything', async () => {
			const client = await service.getMint({urls: ['http://abcdefghijklmnop.onion'], pubkey: '02other'} as CashuWalletMint);
			await expect(client.getInfo()).rejects.toThrow('need a Tor proxy');
			expect(lookedUp()).toEqual([]);
		});

		it("re-checks the address on every request, reaching a local address only for an admin's mint", async () => {
			route('http://10.0.0.9', async () => response(cedar_info));
			const lan = {urls: ['http://10.0.0.9'], pubkey: '02lan'};
			const manager = await service.getMint({...lan, user_id: 'user-1'} as CashuWalletMint);
			await expect(manager.getInfo()).rejects.toThrow('only an admin can add mints on local addresses');
			expect(lookedUp()).toEqual([]);
			const admin = await service.getMint({...lan, user_id: 'admin-1'} as CashuWalletMint);
			await expect(admin.getInfo()).resolves.toMatchObject({name: 'Cedar Mint'});
		});

		it("lets websockets reach local addresses for the Orchard mint and an admin's mint, and no other", async () => {
			const [orchard] = await service.listMints('user-1');
			await service.getMint(orchard);
			await service.getMint({urls: ['http://10.0.0.9'], pubkey: '02lan', user_id: 'user-1'} as CashuWalletMint);
			await service.getMint({urls: ['http://192.168.1.21:3338'], pubkey: '02admin', user_id: 'admin-1'} as CashuWalletMint);
			expect([...transport['local_socket_hosts']]).toEqual(['localhost:3338', '192.168.1.21:3338']);
		});
	});

	describe('removeMint', () => {
		beforeEach(async () => {
			route('https://203.0.113.10', async () => response(cedar_info));
			await service.listMints('user-1');
			await service.addMint('user-1', 'https://203.0.113.10');
		});

		it('refuses the Orchard mint', async () => {
			await expect(service.removeMint('user-1', 'mint-1')).rejects.toMatchObject({
				details: expect.stringContaining('cannot be removed'),
			});
		});

		it('refuses a mint that still holds ecash, has operations in progress, or has a payment not yet minted', async () => {
			proof_repository.count.mockResolvedValueOnce(2);
			await expect(service.removeMint('user-1', 'mint-2')).rejects.toMatchObject({
				details: expect.stringContaining('still holds ecash'),
			});
			operation_repository.count.mockResolvedValueOnce(1);
			await expect(service.removeMint('user-1', 'mint-2')).rejects.toMatchObject({details: expect.stringContaining('in progress')});
			mint_quote_repository.count.mockResolvedValueOnce(1);
			await expect(service.removeMint('user-1', 'mint-2')).rejects.toMatchObject({
				details: 'This mint has a payment not yet in the wallet; refresh it first',
			});
			expect(rows.map((row) => row.id)).toEqual(['mint-1', 'mint-2']);
			expect(mint_quote_repository.update).not.toHaveBeenCalled();
		});

		it('refuses a mint with an onchain deposit it has yet to credit', async () => {
			const deposit = {txid: 'ab'.repeat(32), amount: 5_000, height: 100, paid_when_credited: 5_000};
			mint_quote_repository.find.mockResolvedValueOnce([{amount_paid: 0, deposits: JSON.stringify([deposit])}]);
			await expect(service.removeMint('user-1', 'mint-2')).rejects.toMatchObject({
				details: 'This mint has an onchain deposit still confirming; remove it once it lands',
			});
			expect(rows.map((row) => row.id)).toEqual(['mint-1', 'mint-2']);
		});

		it("removes an empty mint and retires its quotes, never another user's", async () => {
			await expect(service.removeMint('user-2', 'mint-2')).rejects.toMatchObject({details: 'Mint not found in this wallet'});
			await service.removeMint('user-1', 'mint-2');
			expect(rows.map((row) => row.id)).toEqual(['mint-1']);
			expect(mint_quote_repository.update.mock.calls).toEqual([
				[
					{user_id: 'user-1', mint_id: 'mint-2'},
					{latest: false, check_until: expect.any(Number)},
				],
			]);
		});
	});
});
