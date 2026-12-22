/* Core Dependencies */
import {Injectable, Logger} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
import {existsSync} from 'node:fs';

/* Application Dependencies */
import {MintMetricsService} from '#server/modules/cashu/mintmetrics/mintmetrics.service';

/* Native Dependencies */
import {ServiceKind, ServiceSource} from '#server/modules/service-config/enums/service-config.enums';
import {SERVICE_DEFINITIONS} from '#server/modules/service-config/constants/service-config.constants';
import {
	findStrayServiceHosts,
	getServiceVariable,
	normalizeServiceConfig,
	readServiceValues,
	redactServiceUrlCredentials,
	resolveServiceSource,
	validateServiceConfig,
} from '#server/modules/service-config/helpers/service-config.helpers';
import type {ServiceConfig, ServiceGroup, ServiceState} from '#server/modules/service-config/types/service-config.types';

@Injectable()
export class ServiceConfigService {
	private readonly logger = new Logger(ServiceConfigService.name);

	private readonly sources: Partial<Record<ServiceKind, ServiceSource>> = {};
	private readonly errors: Partial<Record<ServiceKind, string | null>> = {};

	constructor(
		private configService: ConfigService,
		private mintMetricsService: MintMetricsService,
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

	/* *******************************************************
		Apply
	******************************************************** */

	/** Load a service's owned values into its config group, or hold it off with a blank group and keep why. */
	public async apply(service: ServiceKind): Promise<void> {
		const definition = SERVICE_DEFINITIONS[service];
		const source = resolveServiceSource(definition, process.env);
		const values = source === ServiceSource.environment ? readServiceValues(definition, process.env) : {};
		const group = normalizeServiceConfig(service, values);
		const problem = validateServiceConfig(service, group, {
			name: (field) => getServiceVariable(definition, field) ?? field,
			fileExists: existsSync,
			docker: this.configService.get<boolean>('mode.docker') ?? false,
		});
		const error = problem && redactServiceUrlCredentials(problem);
		this.writeGroup(definition.group, error ? normalizeServiceConfig(service, {}) : group);
		this.sources[service] = source;
		this.errors[service] = error;
		if (error && !this.configService.get<boolean>('mode.schema_only')) this.logger.error(error);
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
		findStrayServiceHosts(process.env).forEach(({service, host_variable, type_variable}) =>
			this.logger.warn(`${host_variable} is set without ${type_variable}; ${service} stays off — set ${type_variable}`),
		);
	}
}
