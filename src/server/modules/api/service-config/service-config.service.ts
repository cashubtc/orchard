/* Core Dependencies */
import {Injectable, Logger} from '@nestjs/common';

/* Application Dependencies */
import {ErrorService} from '#server/modules/error/error.service';
import {OrchardErrorCode} from '#server/modules/error/error.types';
import {OrchardApiError} from '#server/modules/graphql/classes/orchard-error.class';
import type {ServiceKind} from '#server/modules/service-config/enums/service-config.enums';
import {ServiceConnectionService} from '#server/modules/service-config/service-connection.service';

/* Local Dependencies */
import type {ServiceConnectionInput} from './service-config.input.js';
import {OrchardServiceCheck, OrchardServiceConnection, OrchardServiceConnectionUpdate} from './service-config.model.js';

@Injectable()
export class ApiServiceConfigService {
	private readonly logger = new Logger(ApiServiceConfigService.name);

	constructor(
		private serviceConnectionService: ServiceConnectionService,
		private errorService: ErrorService,
	) {}

	/** Every service's connection, hidden values masked */
	async getConnections(tag: string): Promise<OrchardServiceConnection[]> {
		try {
			const connections = await this.serviceConnectionService.getConnections();
			return connections.map((connection) => new OrchardServiceConnection(connection));
		} catch (error) {
			throw this.toApiError(error, tag);
		}
	}

	/** Test each connection of a service */
	async testConnection(tag: string, service: ServiceKind, values?: ServiceConnectionInput): Promise<OrchardServiceCheck[]> {
		try {
			const results = await this.serviceConnectionService.test(service, values);
			return results.map((result) => new OrchardServiceCheck(result));
		} catch (error) {
			throw this.toApiError(error, tag);
		}
	}

	/** Store and apply a connection the checks accept */
	async updateConnection(
		tag: string,
		service: ServiceKind,
		values: ServiceConnectionInput,
		allow_unreachable: boolean,
	): Promise<OrchardServiceConnectionUpdate> {
		try {
			return new OrchardServiceConnectionUpdate(await this.serviceConnectionService.update(service, values, allow_unreachable));
		} catch (error) {
			throw this.toApiError(error, tag);
		}
	}

	/** Turn a stored service on or off */
	async updateConnectionEnabled(tag: string, service: ServiceKind, enabled: boolean): Promise<OrchardServiceConnection> {
		try {
			const {connection, changes} = await this.serviceConnectionService.updateEnabled(service, enabled);
			return new OrchardServiceConnection(connection, changes);
		} catch (error) {
			throw this.toApiError(error, tag);
		}
	}

	/** The error as GraphQL returns it */
	private toApiError(error: unknown, tag: string): OrchardApiError {
		return new OrchardApiError(this.errorService.resolveError(this.logger, error, tag, {errord: OrchardErrorCode.SettingError}));
	}
}
