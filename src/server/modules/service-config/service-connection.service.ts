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
import type {ServiceStored} from '#server/modules/service-config/types/service-config.types';
import type {
	ServiceConnection,
	ServiceConnectionChange,
	ServiceConnectionEnabledUpdate,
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
		Test
	******************************************************** */

	/** Test the values an update would store, or the service as configured when none are given */
	public async test(service: ServiceKind, values?: ServiceInputValues | null): Promise<ServiceCheckResult[]> {
		if (!values || this.isEnvOwned(service)) return this.serviceTestService.test(service, values);
		const stored = await this.serviceConfigService.readStored(service);
		return this.serviceTestService.test(service, this.mergeValues(service, values, stored));
	}

	/* *******************************************************
		Update
	******************************************************** */

	/** Check, store and apply a service's connection */
	public update(service: ServiceKind, values: ServiceInputValues, allow_unreachable: boolean): Promise<ServiceConnectionUpdate> {
		return this.enqueue(() => this.runUpdate(service, values, allow_unreachable));
	}

	/** Turn a stored service on or off and keep its connection; turning it on runs no connection test */
	public updateEnabled(service: ServiceKind, enabled: boolean): Promise<ServiceConnectionEnabledUpdate> {
		return this.enqueue(() => this.runUpdateEnabled(service, enabled));
	}

	/** Run a change after the ones before it; one at a time across all services */
	private enqueue<T>(change: () => Promise<T>): Promise<T> {
		const run = this.chain.catch(() => {}).then(change);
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
		const stored = await this.serviceConfigService.readStored(service);
		const merged = this.mergeValues(service, values, stored);
		const is_empty = Object.values(merged).every((value) => !value);
		if (is_empty && stored.enabled) this.refuse('Service is on — turn it off before emptying its connection');
		const checks = is_empty ? [] : await this.serviceTestService.test(service, merged);
		if (!this.isAccepted(checks, allow_unreachable)) return {updated: false, checks, changes: []};
		await this.store(service, merged, stored);
		await this.restart(service);
		return {updated: true, checks, changes: this.listChanges(service, merged, stored)};
	}

	/** One toggle; nothing happens when the service is already in that state */
	private async runUpdateEnabled(service: ServiceKind, enabled: boolean): Promise<ServiceConnectionEnabledUpdate> {
		this.requireUnowned(service);
		const stored = await this.serviceConfigService.readStored(service);
		if (this.isUnstored(stored)) this.refuse(`No ${service} connection is stored — add one first`);
		if (stored.enabled === enabled) return {connection: await this.getConnection(service), changes: []};
		await this.writeEntries(service, [this.createEnabledEntry(service, enabled)]);
		await this.restart(service);
		const change = {key: getServiceSettingKey(service, 'enabled'), old_value: String(stored.enabled), new_value: String(enabled)};
		return {connection: await this.getConnection(service), changes: [change]};
	}

	/** Restart a service on what is stored for it now */
	private restart(service: ServiceKind): Promise<void> {
		return this.serviceLifecycleService.restart(service, () => this.serviceConfigService.apply(service));
	}

	/** Typed values as stored text; one left out keeps its stored value while the type stays the same */
	private mergeValues(service: ServiceKind, values: ServiceInputValues, stored: ServiceStored): ServiceStored['values'] {
		const kept = (values.type ?? stored.values.type) === stored.values.type ? stored.values : {};
		return Object.fromEntries(
			SERVICE_DEFINITIONS[service].fields.map(({name}) => [name, (values[name] ?? kept[name] ?? '').toString()]),
		);
	}

	/** Whether env owns a service, so Orchard's stored copy is not in use */
	private isEnvOwned(service: ServiceKind): boolean {
		return this.serviceConfigService.getSource(service) === ServiceSource.environment;
	}

	/** Refuse a service env owns, naming the variable to remove */
	private requireUnowned(service: ServiceKind): void {
		if (!this.isEnvOwned(service)) return;
		const type_variable = getServiceVariable(SERVICE_DEFINITIONS[service], 'type');
		this.refuse(`${type_variable} sets this connection — remove it and restart Orchard`);
	}

	/** Turn a change down, saying what to do instead */
	private refuse(details: string): never {
		throw {code: OrchardErrorCode.SettingError, details};
	}

	/** Invalid values never pass; unreachable ones only when asked to */
	private isAccepted(checks: ServiceCheckResult[], allow_unreachable: boolean): boolean {
		if (checks.some((check) => check.outcome === ServiceCheckOutcome.invalid)) return false;
		return allow_unreachable || checks.every((check) => check.outcome === ServiceCheckOutcome.connected);
	}

	/** Write every field, an empty one included; the first connection also turns the service on */
	private async store(service: ServiceKind, values: ServiceStored['values'], stored: ServiceStored): Promise<void> {
		const entries: SettingEntry[] = SERVICE_DEFINITIONS[service].fields.map((field) => {
			const value = values[field.name];
			return {key: getServiceSettingKey(service, field.name), value, sensitive: isServiceValueHidden(field, value)};
		});
		if (this.isFirst(values, stored)) entries.push(this.createEnabledEntry(service, true));
		await this.writeEntries(service, entries);
	}

	/** The row of a service's on/off switch */
	private createEnabledEntry(service: ServiceKind, enabled: boolean): SettingEntry {
		return {key: getServiceSettingKey(service, 'enabled'), value: String(enabled), sensitive: false};
	}

	/** Write a service's rows, naming the service when the database refuses them */
	private async writeEntries(service: ServiceKind, entries: SettingEntry[]): Promise<void> {
		try {
			await this.settingService.writeValues(entries);
		} catch (error) {
			throw createServiceStorageError(service, error);
		}
	}

	/** The stored rows an update changed, for the event log */
	private listChanges(service: ServiceKind, values: ServiceStored['values'], stored: ServiceStored): ServiceConnectionChange[] {
		const changes = SERVICE_DEFINITIONS[service].fields
			.filter((field) => stored.values[field.name] !== values[field.name])
			.map((field) => ({
				key: getServiceSettingKey(service, field.name),
				old_value: maskServiceValue(field, stored.values[field.name]),
				new_value: maskServiceValue(field, values[field.name]),
			}));
		if (!this.isFirst(values, stored)) return changes;
		return [...changes, {key: getServiceSettingKey(service, 'enabled'), old_value: null, new_value: 'true'}];
	}

	/** Whether these values are the first connection of a service, not an empty one */
	private isFirst(values: ServiceStored['values'], stored: ServiceStored): boolean {
		return !!values.type && this.isUnstored(stored);
	}

	/** Whether Orchard stores no connection for this service, an emptied one included */
	private isUnstored(stored: ServiceStored): boolean {
		return !stored.values.type;
	}
}
