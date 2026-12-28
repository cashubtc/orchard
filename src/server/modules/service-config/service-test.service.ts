/* Core Dependencies */
import {Injectable} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';

/* Application Dependencies */
import {CredentialService} from '#server/modules/credential/credential.service';
import {FetchService} from '#server/modules/fetch/fetch.service';
import {PrometheusService} from '#server/modules/prometheus/prometheus.service';

/* Native Dependencies */
import {ServiceCheck} from '#server/modules/service-config/classes/service-check.class';
import {ServiceCheckInput} from '#server/modules/service-config/classes/service-check-input.class';
import {ServiceFieldError} from '#server/modules/service-config/classes/service-field-error.class';
import {SERVICE_DEFINITIONS} from '#server/modules/service-config/constants/service-config.constants';
import {
	SERVICE_CONNECTED_TITLE,
	SERVICE_FAILURE_TITLES,
	SERVICE_FIELD_LABELS,
	SERVICE_INVALID_TITLE,
} from '#server/modules/service-config/constants/service-test.constants';
import {ServiceKind, ServiceSource} from '#server/modules/service-config/enums/service-config.enums';
import {ServiceCheckOutcome} from '#server/modules/service-config/enums/service-test.enums';
import {getServiceFieldName, normalizeServiceConfig, readServiceInput} from '#server/modules/service-config/helpers/service-config.helpers';
import {
	classifyServiceFailure,
	describeServiceError,
	redactServiceDiagnostic,
	sanitizeServiceIdentity,
} from '#server/modules/service-config/helpers/service-test.helpers';
import type {ServiceConfig, ServiceFieldName, ServiceStored} from '#server/modules/service-config/types/service-config.types';
import type {ServiceCheckResult, ServiceCheckTools, ServiceInputValues} from '#server/modules/service-config/types/service-test.types';

/* Local Dependencies */
import {ServiceConfigService} from './service-config.service.js';

@Injectable()
export class ServiceTestService {
	constructor(
		private configService: ConfigService,
		private credentialService: CredentialService,
		private fetchService: FetchService,
		private prometheusService: PrometheusService,
		private serviceConfigService: ServiceConfigService,
	) {}

	/** Test each connection of a service with exactly the given values, or as configured when none are given */
	public async test(service: ServiceKind, values?: ServiceInputValues | ServiceStored['values'] | null): Promise<ServiceCheckResult[]> {
		const input = values ? this.createTypedInput(service, values) : this.createConfiguredInput(service);
		const checks = ServiceCheck.list(service, input.config);
		const config_error = values ? null : this.getConfigError(service);
		if (config_error) return checks.map((check) => this.createInvalidResult(check, new ServiceFieldError(config_error, [])));
		const is_env = this.serviceConfigService.getSource(service) === ServiceSource.environment;
		const tools: ServiceCheckTools = {
			fetch_service: this.fetchService,
			credential_service: this.credentialService,
			prometheus_service: this.prometheusService,
			assets_dir: this.configService.get<string>('server.assets_dir'),
			docker: is_env && (this.configService.get<boolean>('mode.docker') ?? false),
		};
		return Promise.all(checks.map((check) => this.runCheck(check, input, tools)));
	}

	/* *******************************************************
		Input
	******************************************************** */

	/** The given values alone; the caller has already filled in stored ones */
	private createTypedInput(service: ServiceKind, values: ServiceInputValues | ServiceStored['values']): ServiceCheckInput {
		const definition = SERVICE_DEFINITIONS[service];
		const config = normalizeServiceConfig(service, readServiceInput(definition, values));
		return new ServiceCheckInput(definition, config, this.credentialService, (field) => SERVICE_FIELD_LABELS[field], true);
	}

	/** The service's current config group, its fields named by variable when env owns it */
	private createConfiguredInput(service: ServiceKind): ServiceCheckInput {
		const definition = SERVICE_DEFINITIONS[service];
		const config = this.configService.get<ServiceConfig>(definition.group) ?? {};
		const source = this.serviceConfigService.getSource(service);
		const name = (field: ServiceFieldName): string => getServiceFieldName(definition, field, source);
		return new ServiceCheckInput(definition, config, this.credentialService, name, false);
	}

	/** Why the configured service is held off; its group is blank then, so the checks alone would call everything missing */
	private getConfigError(service: ServiceKind): string | null {
		return this.serviceConfigService.getStatus().find((state) => state.service === service)?.error ?? null;
	}

	/* *******************************************************
		Checks
	******************************************************** */

	/** Run one check to a result; it never rejects, so one failing can't hide another */
	private async runCheck(check: ServiceCheck, input: ServiceCheckInput, tools: ServiceCheckTools): Promise<ServiceCheckResult> {
		try {
			check.validate(input, tools);
			const answer = await check.probe(input, tools);
			return {
				target: check.target,
				outcome: ServiceCheckOutcome.connected,
				title: SERVICE_CONNECTED_TITLE,
				address: check.getAddress(input),
				diagnostic: null,
				fields: [],
				...sanitizeServiceIdentity(answer, input.secrets),
			};
		} catch (error) {
			if (error instanceof ServiceFieldError) return this.createInvalidResult(check, error);
			return this.createFailedResult(check, input, error);
		}
	}

	/** Input turned down before connecting, so there is no address; the message is Orchard's own and may name a path */
	private createInvalidResult(check: ServiceCheck, error: ServiceFieldError): ServiceCheckResult {
		return {
			target: check.target,
			outcome: ServiceCheckOutcome.invalid,
			title: SERVICE_INVALID_TITLE,
			address: null,
			diagnostic: redactServiceDiagnostic(error.message),
			fields: error.fields,
			...sanitizeServiceIdentity({}),
		};
	}

	/** A connection the far side refused, dropped or left hanging */
	private createFailedResult(check: ServiceCheck, input: ServiceCheckInput, error: unknown): ServiceCheckResult {
		const description = describeServiceError(error);
		const failure = classifyServiceFailure(description);
		return {
			target: check.target,
			outcome: ServiceCheckOutcome.failed,
			title: SERVICE_FAILURE_TITLES[failure],
			address: check.getAddress(input),
			diagnostic: redactServiceDiagnostic(description, input.secrets),
			fields: check.getFailureFields(failure),
			...sanitizeServiceIdentity({}),
		};
	}
}
