/* Core Dependencies */
import {existsSync, statSync} from 'node:fs';

/* Application Dependencies */
import type {CredentialService} from '#server/modules/credential/credential.service';

/* Native Dependencies */
import {ServiceFieldError} from '#server/modules/service-config/classes/service-field-error.class';
import {SERVICE_SECRET_FIELDS} from '#server/modules/service-config/constants/service-test.constants';
import {validateMintDatabase, validateServiceType} from '#server/modules/service-config/helpers/service-config.helpers';
import {getServiceUrlPasswords} from '#server/modules/service-config/helpers/service-test.helpers';
import type {ServiceConfig, ServiceDefinition, ServiceFieldName} from '#server/modules/service-config/types/service-config.types';

const PORT_MAX = 65535;
/** Version 2, then a location or an identifier */
const MACAROON_HEX_REGEX = /^020[12]/;
const CERTIFICATE_REGEX = /-----BEGIN ([A-Z0-9]+ )*CERTIFICATE-----/;
const PRIVATE_KEY_REGEX = /-----BEGIN ([A-Z0-9]+ )*PRIVATE KEY-----/;

/** The connection values a service is tested with; each requirement throws a ServiceFieldError when they fall short */
export class ServiceCheckInput {
	/** Values that must not appear in anything a check returns */
	public readonly secrets: string[];

	constructor(
		private readonly definition: ServiceDefinition,
		public readonly config: ServiceConfig,
		private readonly credential_service: CredentialService,
		private readonly name: (field: ServiceFieldName) => string,
		public readonly typed: boolean,
	) {
		this.secrets = [
			...SERVICE_SECRET_FIELDS.map((field) => this.getValue(field)),
			...getServiceUrlPasswords(this.getValue('database')),
		];
	}

	/** A field's value; undefined when missing or not one of the service's fields */
	public getValue(field: ServiceFieldName): string | undefined {
		const key = this.definition.fields.find((candidate) => candidate.name === field)?.config;
		return key ? (this.config[key] as string | undefined) || undefined : undefined;
	}

	/** Every named field is set */
	public require(...fields: ServiceFieldName[]): void {
		const missing = fields.find((field) => !this.getValue(field));
		if (missing) this.reject(missing, this.typed ? 'is required' : 'not configured');
	}

	/** The type is one Orchard supports for the service */
	public requireType(): void {
		this.require('type');
		const error = validateServiceType(this.definition.service, this.config, {name: this.name});
		if (error) throw new ServiceFieldError(error, ['type']);
	}

	/** Host and port of an RPC */
	public requireRpcAddress(): void {
		this.require('host', 'port');
		if (this.getValue('host').includes('@')) this.reject('host', 'must not contain a username or password');
		const port = this.getValue('port');
		if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > PORT_MAX)
			this.reject('port', `must be a number from 1 to ${PORT_MAX}`);
	}

	/** The macaroon loads and is one, so a path can't hand another file to the far side */
	public requireMacaroon(): void {
		this.require('macaroon');
		const macaroon_hex = this.load('macaroon', (value, name) => this.credential_service.loadMacaroonHex(value, name));
		if (!MACAROON_HEX_REGEX.test(macaroon_hex)) this.reject('macaroon', 'must be a .macaroon file or its hex');
		this.secrets.push(macaroon_hex);
	}

	/** The certificate loads and is one */
	public requireCertificate(field: ServiceFieldName): void {
		this.requirePem(field, CERTIFICATE_REGEX, 'must be a PEM certificate file or its text');
	}

	/** The private key loads and is one */
	public requirePrivateKey(field: ServiceFieldName): void {
		this.requirePem(field, PRIVATE_KEY_REGEX, 'must be a PEM private key file or its text');
	}

	/** An http(s) URL the path can be added to, without credentials, which fetch refuses to send */
	public requireUrl(field: ServiceFieldName, path: string): void {
		this.require(field);
		const full_url = `${this.getValue(field)}${path}`;
		const url = URL.canParse(full_url) ? new URL(full_url) : null;
		if (!url || !/^https?:$/.test(url.protocol)) this.reject(field, 'must be an http:// or https:// URL');
		if (url.username || url.password) this.reject(field, 'must not contain a username or password');
		if (/[?#]/.test(full_url)) this.reject(field, 'must not contain a query string or fragment');
	}

	/** A database is set and, for sqlite, its file exists; the Docker hint is about env, so typed values go without */
	public requireMintDatabase(docker: boolean): void {
		this.require('database');
		const fileExists = (path: string): boolean => existsSync(path) && statSync(path).isFile();
		const error = validateMintDatabase(this.config, {name: this.name, fileExists, docker: docker && !this.typed});
		if (error) throw new ServiceFieldError(error, ['database']);
	}

	/** A credential whose content matches what its field holds */
	private requirePem(field: ServiceFieldName, pattern: RegExp, problem: string): void {
		this.require(field);
		const content = this.load(field, (value, name) => this.credential_service.loadPemOrPath(value, name));
		if (!pattern.test(content.toString('utf8'))) this.reject(field, problem);
	}

	/** A credential's content, with a loading problem tied to its field */
	private load<T>(field: ServiceFieldName, loadCredential: (value: string, name: string) => T): T {
		try {
			return loadCredential(this.getValue(field), this.name(field));
		} catch (error) {
			throw new ServiceFieldError(error.message, [field]);
		}
	}

	/** Refuse a field, naming it the way the operator knows it */
	private reject(field: ServiceFieldName, problem: string): never {
		throw new ServiceFieldError(`${this.name(field)} ${problem}`, [field]);
	}
}
