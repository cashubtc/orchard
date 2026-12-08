/* Core Dependencies */
import {ChangeDetectionStrategy, Component, input, output} from '@angular/core';

@Component({
	selector: 'orc-ecash-general-memo-toggle',
	standalone: false,
	templateUrl: './ecash-general-memo-toggle.component.html',
	styleUrl: './ecash-general-memo-toggle.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashGeneralMemoToggleComponent {
	public readonly open = input<boolean>(false);
	public readonly written = input<boolean>(false);

	public readonly toggle = output<void>();
}
