/* Core Dependencies */
import {ChangeDetectionStrategy, Component, inject, input} from '@angular/core';
/* Application Dependencies */
import {ConfigService} from '@client/modules/config/services/config.service';

@Component({
	selector: 'orc-nav-primary-items',
	standalone: false,
	templateUrl: './nav-primary-items.component.html',
	styleUrl: './nav-primary-items.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavPrimaryItemsComponent {
	private readonly configService = inject(ConfigService);

	public active_section = input.required<string>();
	public enabled_bitcoin = input.required<boolean>();
	public enabled_lightning = input.required<boolean>();
	public enabled_mint = input.required<boolean>();
	public online_bitcoin = input.required<boolean>();
	public online_lightning = input.required<boolean>();
	public online_mint = input.required<boolean>();
	public syncing_bitcoin = input.required<boolean>();
	public syncing_lightning = input.required<boolean>();

	/** The Ark section is optional, so its item shows only when an Ark wallet is configured */
	public readonly enabled_ark: boolean = this.configService.config.ark?.enabled ?? false;
}
