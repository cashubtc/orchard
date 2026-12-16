/* Core Dependencies */
import {Injectable, Logger} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';

/* Application Dependencies */
import {MintMetricsService} from '#server/modules/cashu/mintmetrics/mintmetrics.service';

/* Native Dependencies */
import {ServiceKind, type ServiceSource} from '#server/modules/service-config/enums/service-config.enums';
import {SERVICE_DEFINITIONS} from '#server/modules/service-config/constants/service-config.constants';
import {findStrayServiceHosts, resolveServiceSource} from '#server/modules/service-config/helpers/service-config.helpers';
import type {ServiceConfig, ServiceState} from '#server/modules/service-config/types/service-config.types';

@Injectable()
export class ServiceConfigService {
	private readonly logger = new Logger(ServiceConfigService.name);

	private readonly sources: Record<ServiceKind, ServiceSource>;

	constructor(
		private configService: ConfigService,
		private mintMetricsService: MintMetricsService,
	) {
		this.sources = Object.fromEntries(
			Object.values(SERVICE_DEFINITIONS).map((definition) => [definition.service, resolveServiceSource(definition, process.env)]),
		) as Record<ServiceKind, ServiceSource>;
		this.warnStrayHosts();
	}

	/* *******************************************************
		Ownership
	******************************************************** */

	/** Who owns a service, decided once at boot. */
	public getSource(service: ServiceKind): ServiceSource {
		return this.sources[service];
	}

	/** Every service's flags, without connection values or credentials. */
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
			};
		});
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
