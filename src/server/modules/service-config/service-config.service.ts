/* Core Dependencies */
import {Injectable, Logger} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
import {existsSync} from 'node:fs';

/* Application Dependencies */
import {MintMetricsService} from '#server/modules/cashu/mintmetrics/mintmetrics.service';
import {SettingService} from '#server/modules/setting/setting.service';

/* Native Dependencies */
import {ServiceKind, ServiceSource} from '#server/modules/service-config/enums/service-config.enums';
import {SERVICE_DEFINITIONS} from '#server/modules/service-config/constants/service-config.constants';
import {SERVICE_FIELD_LABELS} from '#server/modules/service-config/constants/service-test.constants';
import {
	createServiceStorageError,
	findStrayServiceHosts,
	getServiceFieldName,
	getServiceSettingKey,
	normalizeServiceConfig,
	readServiceInput,
	readServiceValues,
	redactServiceUrlCredentials,
	resolveServiceSource,
	validateServiceConfig,
} from '#server/modules/service-config/helpers/service-config.helpers';
import type {
	ServiceConfig,
	ServiceDefinition,
	ServiceGroup,
	ServiceOwned,
	ServiceState,
	ServiceStored,
} from '#server/modules/service-config/types/service-config.types';

@Injectable()
export class ServiceConfigService {
	private readonly logger = new Logger(ServiceConfigService.name);

	private readonly sources: Partial<Record<ServiceKind, ServiceSource>> = {};
	private readonly errors: Partial<Record<ServiceKind, string | null>> = {};

	constructor(
		private configService: ConfigService,
		private mintMetricsService: MintMetricsService,
		private settingService: SettingService,
	) {
		this.warnStrayHosts();
	}

	/* *******************************************************
		Ownership
	******************************************************** */

	/** Who owns a service, as of its latest apply. */
	public getSource(service: ServiceKind): ServiceSource {
		return this.sources[service] ?? ServiceSource.none;
	}

	/** Every service's flags and config error, without connection values or credentials. */
	public getStatus(): ServiceState[] {
		return Object.values(SERVICE_DEFINITIONS).map((definition) => {
			const group = this.configService.get<ServiceConfig>(definition.group) ?? {};
			const type = group.type ? String(group.type) : null;
			const is_mint = definition.service === ServiceKind.mint;
			return {
				service: definition.service,
				enabled: type !== null,
				type,
				source: this.getSource(definition.service),
				database_type: is_mint ? String(group.database_type) : null,
				metrics: is_mint ? this.mintMetricsService.isEnabled() : null,
				error: this.errors[definition.service] ?? null,
			};
		});
	}

	/** The connection Orchard stores for a service, whoever owns it; never log it. */
	public async readStored(service: ServiceKind): Promise<ServiceStored> {
		const {fields} = SERVICE_DEFINITIONS[service];
		const enabled_key = getServiceSettingKey(service, 'enabled');
		const field_keys = fields.map((field) => getServiceSettingKey(service, field.name));
		try {
			const settings = await this.settingService.readValues([enabled_key, ...field_keys]);
			const values = Object.fromEntries(fields.map((field, index) => [field.name, settings[field_keys[index]]]));
			return {enabled: settings[enabled_key] === 'true', values};
		} catch (error) {
			throw createServiceStorageError(service, error);
		}
	}

	/* *******************************************************
		Apply
	******************************************************** */

	/** Load a service's owned values into its config group, or hold it off with a blank group and keep why. */
	public async apply(service: ServiceKind): Promise<void> {
		const definition = SERVICE_DEFINITIONS[service];
		const {source, values, error: read_error} = await this.readOwned(definition);
		const group = normalizeServiceConfig(service, values);
		const config_error = validateServiceConfig(service, group, {
			name: (field) => getServiceFieldName(definition, field, source),
			fileExists: existsSync,
			docker: source === ServiceSource.environment && (this.configService.get<boolean>('mode.docker') ?? false),
		});
		const problem = read_error ?? config_error;
		const error = problem && redactServiceUrlCredentials(problem);
		this.writeGroup(definition.group, error ? normalizeServiceConfig(service, {}) : group);
		this.sources[service] = source;
		this.errors[service] = error;
		if (!error || this.configService.get<boolean>('mode.schema_only')) return;
		// An env error names its variable; a stored one needs the service
		this.logger.error(source === ServiceSource.environment ? error : `${service}: ${error}`);
	}

	/** A service's owner and that owner's values alone; stored values only while the service is on. */
	private async readOwned(definition: ServiceDefinition): Promise<ServiceOwned> {
		const source = resolveServiceSource(definition, process.env);
		if (source === ServiceSource.environment) return {source, values: readServiceValues(definition, process.env), error: null};
		if (this.configService.get<boolean>('mode.schema_only')) return {source, values: {}, error: null};
		try {
			const {enabled, values} = await this.readStored(definition.service);
			const locked = enabled && definition.fields.find((field) => values[field.name] === null);
			return {
				source: resolveServiceSource(definition, process.env, values.type),
				values: enabled ? readServiceInput(definition, values) : {},
				error: locked ? `Stored ${SERVICE_FIELD_LABELS[locked.name]} cannot be decrypted — enter it again` : null,
			};
		} catch (error) {
			return {source, values: {}, error: error.details};
		}
	}

	/** Replace a config group; the array path keeps set() from mirroring it into process.env. */
	private writeGroup(group: ServiceGroup, config: ServiceConfig): void {
		this.configService.set([group] as unknown as string, config);
	}

	/* *******************************************************
		Boot
	******************************************************** */

	/** Name the type variable an operator likely forgot. */
	private warnStrayHosts(): void {
		findStrayServiceHosts(process.env).forEach(({host_variable, type_variable}) =>
			this.logger.warn(`${host_variable} is set without ${type_variable}; Orchard ignores it — set ${type_variable} or remove it`),
		);
	}
}
