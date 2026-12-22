/* Core Dependencies */
import {expect} from '@jest/globals';
import {Injectable, Logger, Module, type OnApplicationBootstrap, type OnModuleInit} from '@nestjs/common';
import {ConfigModule, ConfigService} from '@nestjs/config';
import {Test, type TestingModule} from '@nestjs/testing';
/* Application Dependencies */
import {MintMetricsModule} from '#server/modules/cashu/mintmetrics/mintmetrics.module';
import {MintMetricsService} from '#server/modules/cashu/mintmetrics/mintmetrics.service';
import {SERVICE_CONFIG_APPLIED} from '#server/modules/service-config/constants/service-config.constants';
import {loadServiceGroupsFromEnv, normalizeServiceConfig} from '#server/modules/service-config/helpers/service-config.helpers';
import {ServiceKind} from '#server/modules/service-config/enums/service-config.enums';
/* Local Dependencies */
import {ServiceConfigModule} from './service-config.module.js';
import {ServiceTestService} from './service-test.service.js';

const ENV: NodeJS.ProcessEnv = {BITCOIN_TYPE: 'knots', BITCOIN_RPC_HOST: 'bitcoind', LIGHTNING_TYPE: 'lnd', LIGHTNING_RPC_HOST: 'lnd'};

@Injectable()
class HookProbe implements OnModuleInit, OnApplicationBootstrap {
	public readonly seen: Record<string, unknown>[] = [];

	constructor(private configService: ConfigService) {}

	onModuleInit(): void {
		this.record();
	}

	onApplicationBootstrap(): void {
		this.record();
	}

	/** Capture the groups an integration would read in its hook. */
	private record(): void {
		this.seen.push({bitcoin: this.configService.get('bitcoin'), lightning: this.configService.get('lightning')});
	}
}

@Module({providers: [HookProbe], exports: [HookProbe]})
class HookProbeModule {}

@Module({providers: [{provide: MintMetricsService, useValue: {isEnabled: () => false}}], exports: [MintMetricsService]})
class MintMetricsStubModule {}

describe('ServiceConfigModule', () => {
	const original_env = process.env;
	let error: jest.SpiedFunction<Logger['error']>;
	let exit: jest.SpiedFunction<typeof process.exit>;
	let module_ref: TestingModule;
	let env_keys: string[];

	beforeEach(async () => {
		process.env = {...ENV};
		env_keys = Object.keys(process.env);
		error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
		exit = jest.spyOn(process, 'exit').mockImplementation(() => undefined as never);
		module_ref = await Test.createTestingModule({
			imports: [
				ConfigModule.forRoot({isGlobal: true, ignoreEnvFile: true, load: [() => loadServiceGroupsFromEnv(ENV)]}),
				HookProbeModule,
				ServiceConfigModule,
			],
		})
			.overrideModule(MintMetricsModule)
			.useModule(MintMetricsStubModule)
			.compile();
		await module_ref.init();
	});

	afterEach(async () => {
		await module_ref.close();
		process.env = original_env;
		error.mockRestore();
		exit.mockRestore();
	});

	it('applies every service before any lifecycle hook', () => {
		const seen = module_ref.get(HookProbe).seen;
		expect(module_ref.get(SERVICE_CONFIG_APPLIED)).toBe(true);
		expect(seen).toHaveLength(2);
		seen.forEach((groups) => expect(groups.bitcoin).toEqual(normalizeServiceConfig(ServiceKind.bitcoin, {})));
	});

	it('provides the connection test, which gives the reason a service is held off', async () => {
		const [rpc] = await module_ref.get(ServiceTestService).test(ServiceKind.bitcoin);
		expect(rpc).toEqual(expect.objectContaining({outcome: 'invalid', diagnostic: 'Invalid BITCOIN_TYPE: knots'}));
	});

	it('leaves a valid neighbour exactly as env loaded it', () => {
		const loaded = JSON.stringify(loadServiceGroupsFromEnv(ENV).lightning);
		module_ref.get(HookProbe).seen.forEach((groups) => expect(JSON.stringify(groups.lightning)).toBe(loaded));
	});

	it('logs the bad service once and never exits', () => {
		expect(error).toHaveBeenCalledTimes(1);
		expect(error).toHaveBeenCalledWith('Invalid BITCOIN_TYPE: knots');
		expect(exit).not.toHaveBeenCalled();
	});

	it('adds nothing to process.env', () => {
		expect(Object.keys(process.env)).toEqual(env_keys);
	});
});
