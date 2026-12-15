/* Core Dependencies */
import {ChangeDetectionStrategy, Component, Type, inject} from '@angular/core';
/* Native Dependencies */
import {FORM_PANEL_COMPONENT} from '@client/modules/form/services/form-panel/form-panel.types';
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';

/** Wraps every panel FormPanelService opens, without a box of its own, carrying the panel's motion direction */
@Component({
	selector: 'orc-form-panel-shell',
	standalone: false,
	templateUrl: './form-panel-shell.component.html',
	styleUrl: './form-panel-shell.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
	providers: [FormPanelMotionService],
	host: {
		'[attr.data-nav]': 'motion.nav()',
	},
})
export class FormPanelShellComponent {
	public readonly motion = inject(FormPanelMotionService);

	public readonly component: Type<unknown> = inject(FORM_PANEL_COMPONENT);
}
