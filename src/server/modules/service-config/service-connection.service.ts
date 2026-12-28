/* Core Dependencies */
import {Injectable} from '@nestjs/common';

/* Application Dependencies */
import {OrchardErrorCode} from '#server/modules/error/error.types';
import {ServiceLifecycleService} from '#server/modules/service-lifecycle/service-lifecycle.service';
import {SettingService} from '#server/modules/setting/setting.service';
import type {SettingEntry} from '#server/modules/setting/types/setting.types';

/* Native Dependencies */
import {SERVICE_DEFINITIONS} from '#server/modules/service-config/constants/service-config.constants';
import {ServiceKind, ServiceSource} from '#server/modules/service-config/enums/service-config.enums';
import {ServiceCheckOutcome} from '#server/modules/service-config/enums/service-test.enums';
import {
	createServiceStorageError,
	getServiceSettingKey,
	getServiceVariable,
	isServiceValueHidden,
	maskServiceValue,
} from '#server/modules/service-config/helpers/service-config.helpers';
import type {ServiceField, ServiceStored} from '#server/modules/service-config/types/service-config.types';
import type {
	ServiceConnection,
	ServiceConnectionChange,
	ServiceConnectionUpdate,
} from '#server/modules/service-config/types/service-connection.types';
import type {ServiceCheckResult, ServiceInputValues} from '#server/modules/service-config/types/service-test.types';

/* Local Dependencies */
import {ServiceConfigService} from './service-config.service.js';
import {ServiceTestService} from './service-test.service.js';

@Injectable()
export class ServiceConnectionService {
	private chain: Promise<unknown> = Promise.resolve();

	constructor(
		private settingService: SettingService,
		private serviceConfigService: ServiceConfigService,
		private serviceTestService: ServiceTestService,
		private serviceLifecycleService: ServiceLifecycleService,
	) {}

	/* *******************************************************
		Read
	******************************************************** */

	/** Every service's connection as its owner has it, hidden values masked */
	public async getConnections(): Promise<ServiceConnection[]> {
		return Promise.all(Object.values(ServiceKind).map((service) => this.getConnection(service)));
	}

	/** One service's connection; env values come from env itself, since a held-off service has a blank config group */
	private async getConnection(service: ServiceKind): Promise<ServiceConnection> {
		const source = this.serviceConfigService.getSource(service);
		const stored = source === ServiceSource.environment ? null : await this.serviceConfigService.readStored(service);
		const fields = SERVICE_DEFINITIONS[service].fields.map((field) => {
			const value = stored ? stored.values[field.name] : process.env[field.env];
			return {
				name: field.name,
				value: maskServiceValue(field, value),
				hidden: isServiceValueHidden(field, value),
				variable: stored ? null : field.env,
			};
		});
		return {service, source, enabled: stored?.enabled ?? true, fields};
	}

	/* *******************************************************
		Update
	******************************************************** */

	/** Check, store and apply a service's connection; one update at a time across all services */
	public update(service: ServiceKind, values: ServiceInputValues, allow_unreachable: boolean): Promise<ServiceConnectionUpdate> {
		const run = this.chain.catch(() => {}).then(() => this.runUpdate(service, values, allow_unreachable));
		this.chain = run;
		return run;
	}

	/** One update; the service restarts on its new values, unless the checks turn them down */
	private async runUpdate(
		service: ServiceKind,
		values: ServiceInputValues,
		allow_unreachable: boolean,
	): Promise<ServiceConnectionUpdate> {
		this.requireUnowned(service);
		const checks = await this.serviceTestService.test(service, values);
		if (!this.isAccepted(checks, allow_unreachable)) return {updated: false, checks, changes: []};
		const stored = await this.serviceConfigService.readStored(service);
		await this.store(service, values, stored);
		await this.serviceLifecycleService.restart(service, () => this.serviceConfigService.apply(service));
		return {updated: true, checks, changes: this.listChanges(service, values, stored)};
	}

	/** Refuse a service env owns, naming the variable to remove */
	private requireUnowned(service: ServiceKind): void {
		if (this.serviceConfigService.getSource(service) !== ServiceSource.environment) return;
		const type_variable = getServiceVariable(SERVICE_DEFINITIONS[service], 'type');
		throw {code: OrchardErrorCode.SettingError, details: `${type_variable} sets this connection — remove it and restart Orchard`};
	}

	/** Invalid values never pass; unreachable ones only when asked to */
	private isAccepted(checks: ServiceCheckResult[], allow_unreachable: boolean): boolean {
		if (checks.some((check) => check.outcome === ServiceCheckOutcome.invalid)) return false;
		return allow_unreachable || checks.every((check) => check.outcome === ServiceCheckOutcome.connected);
	}

	/** Write every field, an empty one included; the first time also turns the service on */
	private async store(service: ServiceKind, values: ServiceInputValues, stored: ServiceStored): Promise<void> {
		const entries: SettingEntry[] = SERVICE_DEFINITIONS[service].fields.map((field) => {
			const value = this.getText(values, field);
			return {key: getServiceSettingKey(service, field.name), value, sensitive: isServiceValueHidden(field, value)};
		});
		if (this.isUnstored(stored)) entries.push({key: getServiceSettingKey(service, 'enabled'), value: 'true', sensitive: false});
		try {
			await this.settingService.writeValues(entries);
		} catch (error) {
			throw createServiceStorageError(service, error);
		}
	}

	/** The stored rows an update changed, for the event log */
	private listChanges(service: ServiceKind, values: ServiceInputValues, stored: ServiceStored): ServiceConnectionChange[] {
		const changes = SERVICE_DEFINITIONS[service].fields
			.filter((field) => stored.values[field.name] !== this.getText(values, field))
			.map((field) => ({
				key: getServiceSettingKey(service, field.name),
				old_value: maskServiceValue(field, stored.values[field.name]),
				new_value: maskServiceValue(field, this.getText(values, field)),
			}));
		if (!this.isUnstored(stored)) return changes;
		return [...changes, {key: getServiceSettingKey(service, 'enabled'), old_value: null, new_value: 'true'}];
	}

	/** A typed value the way it is stored, empty when left out */
	private getText(values: ServiceInputValues, field: ServiceField): string {
		return values[field.name]?.toString() ?? '';
	}

	/** Whether Orchard has never stored this service */
	private isUnstored(stored: ServiceStored): boolean {
		return !stored.values.type;
	}
}
