/* Core Dependencies */
import {ChangeDetectionStrategy, Component, computed, input} from '@angular/core';
/* Application Dependencies */
import type {ConfigServiceStatus} from '@client/modules/config/classes/config-service-status.class';
import type {DeviceType} from '@client/modules/layout/types/device.types';
/* Native Dependencies */
import type {ServiceConfigConnection} from '@client/modules/service-config/classes/service-config-connection.class';
import {getServiceConfigTypeName, getServiceConfigTypeOptions} from '@client/modules/service-config/helpers/service-config.helpers';
/* Shared Dependencies */
import {ServiceKind, ServiceSource} from '@shared/generated.types';

const SERVICE_DISPLAY: Record<ServiceKind, {title: string; icon: string; svg_icon: boolean}> = {
	[ServiceKind.Bitcoin]: {title: 'Bitcoin', icon: 'bitcoin_outline', svg_icon: true},
	[ServiceKind.Lightning]: {title: 'Lightning', icon: 'bolt', svg_icon: false},
	[ServiceKind.TaprootAssets]: {title: 'Taproot Assets', icon: 'token', svg_icon: false},
	[ServiceKind.Mint]: {title: 'Mint', icon: 'account_balance', svg_icon: false},
};

const SOURCE_LABELS: Record<ServiceSource, string | null> = {
	[ServiceSource.Environment]: 'From env',
	[ServiceSource.Orchard]: 'Saved in Orchard',
	[ServiceSource.None]: null,
};

@Component({
	selector: 'orc-service-config-connection-card',
	standalone: false,
	templateUrl: './service-config-connection-card.component.html',
	styleUrl: './service-config-connection-card.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ServiceConfigConnectionCardComponent {
	public readonly status = input.required<ConfigServiceStatus>();
	public readonly connection = input<ServiceConfigConnection | null>(null);
	public readonly device_type = input.required<DeviceType>();

	public readonly display = computed(() => SERVICE_DISPLAY[this.status().service]);
	public readonly source_label = computed(() => SOURCE_LABELS[this.status().source]);
	/** A stored connection that can't be read has no owner but does have an error. */
	public readonly configured = computed(() => this.status().source !== ServiceSource.None || !!this.status().error);

	/** The server reports no type for a service that isn't running, so the connection's own fills in. */
	public readonly name = computed(() => {
		const {service, type} = this.status();
		return getServiceConfigTypeName(service, type ?? this.getField('type')) ?? this.display().title;
	});

	public readonly type_options = computed(() => getServiceConfigTypeOptions(this.status().service));

	public readonly address = computed(() => [this.getField('host'), this.getField('port')].filter(Boolean).join(':'));

	public readonly state = computed(() => {
		const {enabled, error} = this.status();
		if (error) return {label: 'Not running', color_class: 'orc-status-warning-color'};
		return enabled ? null : {label: 'Off', color_class: 'orc-outline-color'};
	});

	/** Value of one of the connection's fields; null when unset or not loaded. */
	private getField(name: string): string | null {
		return this.connection()?.fields.find((field) => field.name === name)?.value ?? null;
	}
}
