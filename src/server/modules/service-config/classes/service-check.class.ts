/* Vendor Dependencies */
import {type Client, Metadata} from '@grpc/grpc-js';
import {DateTime} from 'luxon';

/* Application Dependencies */
import type {Config} from '#server/config/configuration.type';
import {BitcoinType} from '#server/modules/bitcoin/bitcoin.enums';
import {createCoreRpcTarget} from '#server/modules/bitcoin/core/factories/corerpc.factory';
import {makeCoreRpcRequest} from '#server/modules/bitcoin/core/helpers/core.helpers';
import {MintType} from '#server/modules/cashu/cashu.enums';
import {createCdkMintClient, createCdkRpcMetadata} from '#server/modules/cashu/cdk/factories/cdkclient.factory';
import {fetchCashuMintInfo} from '#server/modules/cashu/mintapi/helpers/cashumintapi.helpers';
import {MintDatabaseType} from '#server/modules/cashu/mintdb/cashumintdb.enums';
import {getPostgresSslMode} from '#server/modules/cashu/mintdb/cashumintdb.helpers';
import type {CashuMintDatabase} from '#server/modules/cashu/mintdb/cashumintdb.types';
import {createCashuMintDatabase} from '#server/modules/cashu/mintdb/factories/cashumintdb.factory';
import {createCashuMintRpcChannel} from '#server/modules/cashu/mintrpc/factories/cashumintrpc.factory';
import {createNutshellMintClient} from '#server/modules/cashu/nutshell/factories/nutshellclient.factory';
import {createGrpcThrowawayChannel} from '#server/modules/grpc/factories/grpcchannel.factory';
import {callGrpcUnary, closeGrpcChannel} from '#server/modules/grpc/helpers/grpc.helpers';
import type {GrpcChannel} from '#server/modules/grpc/types/grpc.types';
import {LightningType} from '#server/modules/lightning/lightning.enums';
import {createClnChannel, createClnNodeClient} from '#server/modules/lightning/cln/factories/clnclient.factory';
import {createLndChannel, createLndLightningClient} from '#server/modules/lightning/lnd/factories/lndclient.factory';
import {TaprootAssetsType} from '#server/modules/tapass/tapass.enums';
import {createTapdChannel, createTapdTaprootAssetsClient} from '#server/modules/tapass/tapd/factories/tapdclient.factory';

/* Native Dependencies */
import type {ServiceCheckInput} from '#server/modules/service-config/classes/service-check-input.class';
import {ServiceFieldError} from '#server/modules/service-config/classes/service-field-error.class';
import {SERVICE_CHECK_SQLITE_BUSY_MS, SERVICE_CHECK_TIMEOUT_MS} from '#server/modules/service-config/constants/service-test.constants';
import {ServiceKind} from '#server/modules/service-config/enums/service-config.enums';
import {ServiceCheckFailure, ServiceCheckTarget} from '#server/modules/service-config/enums/service-test.enums';
import {getServiceUrlPasswords} from '#server/modules/service-config/helpers/service-test.helpers';
import type {ServiceConfig, ServiceFieldName} from '#server/modules/service-config/types/service-config.types';
import type {ServiceCheckAnswer, ServiceCheckTools} from '#server/modules/service-config/types/service-test.types';

/** How one connection of a service is tested: what its input needs, where it goes and what to ask there */
export abstract class ServiceCheck {
	abstract readonly target: ServiceCheckTarget;
	/** Fields to highlight when the far side can't be reached or isn't what was expected */
	protected abstract readonly address_fields: ServiceFieldName[];
	/** Fields to highlight when it turns the credentials down; the address when it takes none */
	protected readonly credential_fields: ServiceFieldName[] | null = null;
	/** Fields to highlight when TLS fails; the address when no field sets it up */
	protected readonly certificate_fields: ServiceFieldName[] | null = null;

	/** Every check that applies to a service with this config */
	static list(service: ServiceKind, config: ServiceConfig): ServiceCheck[] {
		const type = String(config.type);
		const rpc_checks: Record<string, ServiceCheck> = SERVICE_RPC_CHECKS[service];
		const rpc_check = Object.hasOwn(rpc_checks, type) ? rpc_checks[type] : SERVICE_UNTYPED_CHECK;
		const other_checks = service === ServiceKind.mint ? SERVICE_MINT_CHECKS : [];
		return [rpc_check, ...other_checks.filter((check) => check.applies(config))];
	}

	/** Throws a ServiceFieldError for input that can't work, before anything is contacted */
	abstract validate(input: ServiceCheckInput, tools: ServiceCheckTools): void;

	/** Where it connects, without credentials; null when the input doesn't say */
	abstract getAddress(input: ServiceCheckInput): string | null;

	/** Connects, asks who is there and disconnects */
	abstract probe(input: ServiceCheckInput, tools: ServiceCheckTools): Promise<ServiceCheckAnswer>;

	/** Whether a service with this config has the connection at all */
	public applies(_config: ServiceConfig): boolean {
		return true;
	}

	/** Fields to highlight for a failure */
	public getFailureFields(failure: ServiceCheckFailure): ServiceFieldName[] {
		if (failure === ServiceCheckFailure.credentials) return this.credential_fields ?? this.address_fields;
		if (failure === ServiceCheckFailure.certificate) return this.certificate_fields ?? this.address_fields;
		// A server that turns down a client certificate may just hang up
		if (failure === ServiceCheckFailure.dropped) return [...new Set([...this.address_fields, ...(this.certificate_fields ?? [])])];
		return this.address_fields;
	}
}

/** An RPC reached by host and port */
abstract class ServiceRpcCheck extends ServiceCheck {
	readonly target = ServiceCheckTarget.rpc;
	protected readonly address_fields: ServiceFieldName[] = ['host', 'port'];

	/** Host and port, plus what each type adds */
	public validate(input: ServiceCheckInput): void {
		input.requireRpcAddress();
	}

	public getAddress(input: ServiceCheckInput): string {
		return `${input.getValue('host').replace(/^https?:\/\//, '')}:${input.getValue('port')}`;
	}
}

/** Stands in for an RPC whose type is missing or unknown, so it never gets past its input */
class ServiceUntypedCheck extends ServiceRpcCheck {
	public validate(input: ServiceCheckInput): void {
		input.requireType();
	}

	public async probe(): Promise<ServiceCheckAnswer> {
		throw new Error('No connection test for this type');
	}
}

/** Bitcoin Core over JSON-RPC */
class ServiceCoreCheck extends ServiceRpcCheck {
	protected readonly credential_fields: ServiceFieldName[] = ['user', 'password'];

	public validate(input: ServiceCheckInput): void {
		super.validate(input);
		input.require('user', 'password');
		input.secrets.push(Buffer.from(`${input.getValue('user')}:${input.getValue('password')}`).toString('base64'));
	}

	public async probe(input: ServiceCheckInput, tools: ServiceCheckTools): Promise<ServiceCheckAnswer> {
		const target = createCoreRpcTarget(input.config as Config['bitcoin']);
		const options = {strict: true, timeout_ms: SERVICE_CHECK_TIMEOUT_MS};
		const info = await makeCoreRpcRequest(tools.fetch_service, target, 'getblockchaininfo', [], options);
		if (!info?.chain) throw new Error('Bitcoin RPC getblockchaininfo: no chain in the response');
		return {network: info.chain, block_height: info.blocks};
	}
}

/** A gRPC service that answers an info call; its channel is closed however the call ends */
abstract class ServiceGrpcCheck extends ServiceRpcCheck {
	protected readonly method: string = 'GetInfo';
	protected abstract readonly certificate_fields: ServiceFieldName[];

	protected abstract createChannel(input: ServiceCheckInput, tools: ServiceCheckTools): GrpcChannel;
	protected abstract createClient(channel: GrpcChannel, assets_dir: string): Client;
	protected abstract readInfo(info: any): ServiceCheckAnswer;

	/** Headers sent with the call */
	protected createMetadata(): Metadata {
		return new Metadata();
	}

	public async probe(input: ServiceCheckInput, tools: ServiceCheckTools): Promise<ServiceCheckAnswer> {
		const client = this.createClient(this.openChannel(input, tools), tools.assets_dir);
		try {
			return this.readInfo(await callGrpcUnary(client, this.method, {}, SERVICE_CHECK_TIMEOUT_MS, this.createMetadata()));
		} finally {
			closeGrpcChannel(client);
		}
	}

	/** The channel, which parses its certificates and key without connecting */
	private openChannel(input: ServiceCheckInput, tools: ServiceCheckTools): GrpcChannel {
		try {
			return createGrpcThrowawayChannel(this.createChannel(input, tools));
		} catch (error) {
			throw new ServiceFieldError(error.message, this.certificate_fields);
		}
	}
}

/** A gRPC service that takes a macaroon over TLS */
abstract class ServiceMacaroonCheck extends ServiceGrpcCheck {
	protected readonly credential_fields: ServiceFieldName[] = ['macaroon'];
	protected readonly certificate_fields: ServiceFieldName[] = ['cert'];

	public validate(input: ServiceCheckInput): void {
		super.validate(input);
		input.requireMacaroon();
		input.requireCertificate('cert');
	}
}

class ServiceLndCheck extends ServiceMacaroonCheck {
	protected readonly createClient = createLndLightningClient;

	protected createChannel(input: ServiceCheckInput, tools: ServiceCheckTools): GrpcChannel {
		return createLndChannel(input.config as Config['lightning'], tools.credential_service);
	}

	protected readInfo(info: any): ServiceCheckAnswer {
		return {name: info.alias, version: info.version, network: info.chains?.[0]?.network, block_height: info.block_height};
	}
}

class ServiceTapdCheck extends ServiceMacaroonCheck {
	protected readonly createClient = createTapdTaprootAssetsClient;

	protected createChannel(input: ServiceCheckInput, tools: ServiceCheckTools): GrpcChannel {
		return createTapdChannel(input.config as Config['taproot_assets'], tools.credential_service);
	}

	protected readInfo(info: any): ServiceCheckAnswer {
		return {name: info.node_alias, version: info.version, network: info.network, block_height: info.block_height};
	}
}

class ServiceClnCheck extends ServiceGrpcCheck {
	protected readonly method = 'Getinfo';
	protected readonly credential_fields: ServiceFieldName[] = ['cert', 'key'];
	protected readonly certificate_fields: ServiceFieldName[] = ['ca', 'cert', 'key'];
	protected readonly createClient = createClnNodeClient;

	public validate(input: ServiceCheckInput): void {
		super.validate(input);
		requireMutualTls(input);
	}

	protected createChannel(input: ServiceCheckInput, tools: ServiceCheckTools): GrpcChannel {
		return createClnChannel(input.config as Config['lightning'], tools.credential_service);
	}

	protected readInfo(info: any): ServiceCheckAnswer {
		return {name: info.alias, version: info.version, network: info.network, block_height: info.blockheight};
	}
}

/** A mint's management RPC, over mutual TLS when it is on */
abstract class ServiceMintRpcCheck extends ServiceGrpcCheck {
	protected readonly credential_fields: ServiceFieldName[] = ['cert', 'key'];
	protected readonly certificate_fields: ServiceFieldName[] = ['mtls', 'ca', 'cert', 'key'];
	protected abstract readonly label: string;

	public validate(input: ServiceCheckInput): void {
		super.validate(input);
		if (input.config.rpc_mtls) requireMutualTls(input);
	}

	protected createChannel(input: ServiceCheckInput, tools: ServiceCheckTools): GrpcChannel {
		return createCashuMintRpcChannel(input.config as Config['cashu'], tools.credential_service, this.label);
	}

	protected readInfo(info: any): ServiceCheckAnswer {
		return {name: info.name, version: info.version};
	}
}

class ServiceCdkCheck extends ServiceMintRpcCheck {
	protected readonly label = 'CDK';
	protected readonly createClient = createCdkMintClient;

	protected createMetadata(): Metadata {
		return createCdkRpcMetadata();
	}
}

class ServiceNutshellCheck extends ServiceMintRpcCheck {
	protected readonly label = 'Nutshell';
	protected readonly createClient = createNutshellMintClient;
}

/** The mint's own database, opened read-only */
class ServiceMintDatabaseCheck extends ServiceCheck {
	readonly target = ServiceCheckTarget.database;
	protected readonly address_fields: ServiceFieldName[] = ['database'];
	protected readonly certificate_fields: ServiceFieldName[] = ['database', 'database_ca', 'database_cert', 'database_key'];

	/** Its certificates count only when the URL asks to verify the server, as when Orchard connects */
	public validate(input: ServiceCheckInput, tools: ServiceCheckTools): void {
		input.requireMintDatabase(tools.docker);
		if (input.config.database_type !== MintDatabaseType.postgres) return;
		if (!getPostgresSslMode(input.getValue('database'))?.startsWith('verify-')) return;
		if (input.getValue('database_ca')) input.requireCertificate('database_ca');
		if (input.getValue('database_cert')) input.requireCertificate('database_cert');
		if (input.getValue('database_key')) input.requirePrivateKey('database_key');
	}

	/** The sqlite file, or the postgres host and database name */
	public getAddress(input: ServiceCheckInput): string | null {
		const database = input.getValue('database');
		if (input.config.database_type === MintDatabaseType.sqlite) return database;
		if (!URL.canParse(database)) return null;
		const {host, pathname} = new URL(database);
		// An unescaped password can spill into the parsed host and path
		return `${host}${pathname}`.replace(/^.*@/, '');
	}

	public async probe(input: ServiceCheckInput, tools: ServiceCheckTools): Promise<ServiceCheckAnswer> {
		const client = createCashuMintDatabase(input.config as Config['cashu'], tools.credential_service, SERVICE_CHECK_TIMEOUT_MS);
		try {
			await this.query(client, input);
			return {};
		} finally {
			this.close(client);
		}
	}

	/** One trivial read; connecting and reading share the time limit */
	private async query(client: CashuMintDatabase, input: ServiceCheckInput): Promise<void> {
		if (client.type === MintDatabaseType.sqlite) {
			client.database.pragma(`busy_timeout = ${SERVICE_CHECK_SQLITE_BUSY_MS}`);
			client.database.prepare('SELECT 1').get();
			return;
		}
		// pg emits a dropped connection as an error event, which is fatal without a listener
		client.database.on('error', () => undefined);
		// pg would otherwise fill a missing password in from PGPASSWORD or .pgpass
		if (input.typed && getServiceUrlPasswords(input.getValue('database')).length === 0) client.database.password = '';
		const deadline = DateTime.now().plus({milliseconds: SERVICE_CHECK_TIMEOUT_MS});
		await client.database.connect();
		const query_timeout = Math.max(1, deadline.diffNow().toMillis());
		await client.database.query({text: 'SELECT 1', query_timeout});
	}

	/** Not awaited: a hung postgres server may never confirm */
	private close(client: CashuMintDatabase): void {
		if (client.type === MintDatabaseType.sqlite) client.database.close();
		else void client.database.end();
	}
}

/** An HTTP endpoint of the mint under a URL the operator sets */
abstract class ServiceMintHttpCheck extends ServiceCheck {
	protected abstract readonly field: ServiceFieldName;
	protected abstract readonly path: string;

	public validate(input: ServiceCheckInput): void {
		input.requireUrl(this.field, this.path);
	}

	public getAddress(input: ServiceCheckInput): string {
		const {origin, pathname} = new URL(`${input.getValue(this.field)}${this.path}`);
		return `${origin}${pathname}`;
	}
}

/** The mint's public API */
class ServiceMintApiCheck extends ServiceMintHttpCheck {
	readonly target = ServiceCheckTarget.api;
	protected readonly address_fields: ServiceFieldName[] = ['api'];
	protected readonly field = 'api';
	protected readonly path = '/v1/info';

	public async probe(input: ServiceCheckInput, tools: ServiceCheckTools): Promise<ServiceCheckAnswer> {
		const options = {strict: true, timeout_ms: SERVICE_CHECK_TIMEOUT_MS};
		const info = await fetchCashuMintInfo(tools.fetch_service, input.getValue(this.field), options);
		return {name: info?.name, version: info?.version};
	}
}

/** cdk's Prometheus exporter, which a mint may leave off */
class ServiceMintMetricsCheck extends ServiceMintHttpCheck {
	readonly target = ServiceCheckTarget.metrics;
	protected readonly address_fields: ServiceFieldName[] = ['metrics'];
	protected readonly field = 'metrics';
	protected readonly path = '/metrics';

	public applies(config: ServiceConfig): boolean {
		return config.type === MintType.CDK && !!config.metrics_api;
	}

	public async probe(input: ServiceCheckInput, tools: ServiceCheckTools): Promise<ServiceCheckAnswer> {
		const url = `${input.getValue(this.field)}${this.path}`;
		const families = await tools.prometheus_service.scrapeMetrics(url, SERVICE_CHECK_TIMEOUT_MS);
		if (families.length === 0) throw new Error(`No Prometheus metrics at ${url}`);
		return {};
	}
}

/** CA, client certificate and key are all set and load */
function requireMutualTls(input: ServiceCheckInput): void {
	input.requireCertificate('ca');
	input.requireCertificate('cert');
	input.requirePrivateKey('key');
}

/** RPC check of each service type; kept with the classes so nothing else can create them before they're defined */
const SERVICE_RPC_CHECKS: {
	[ServiceKind.bitcoin]: Record<BitcoinType, ServiceCheck>;
	[ServiceKind.lightning]: Record<LightningType, ServiceCheck>;
	[ServiceKind.taproot_assets]: Record<TaprootAssetsType, ServiceCheck>;
	[ServiceKind.mint]: Record<MintType, ServiceCheck>;
} = {
	[ServiceKind.bitcoin]: {[BitcoinType.CORE]: new ServiceCoreCheck()},
	[ServiceKind.lightning]: {[LightningType.LND]: new ServiceLndCheck(), [LightningType.CLN]: new ServiceClnCheck()},
	[ServiceKind.taproot_assets]: {[TaprootAssetsType.TAPD]: new ServiceTapdCheck()},
	[ServiceKind.mint]: {[MintType.CDK]: new ServiceCdkCheck(), [MintType.NUTSHELL]: new ServiceNutshellCheck()},
};
const SERVICE_UNTYPED_CHECK = new ServiceUntypedCheck();
const SERVICE_MINT_CHECKS: ServiceCheck[] = [new ServiceMintDatabaseCheck(), new ServiceMintApiCheck(), new ServiceMintMetricsCheck()];
