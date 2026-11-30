/* Core Dependencies */
import {ChangeDetectionStrategy, Component, computed, input, output} from '@angular/core';
/* Native Dependencies */
import {ECASH_METHOD_DISPLAY} from '@client/modules/ecash/modules/ecash-general/constants/ecash-general.constants';
import {EcashMethod} from '@client/modules/ecash/modules/ecash-general/types/ecash-general.types';

@Component({
	selector: 'orc-ecash-general-method-chip',
	standalone: false,
	templateUrl: './ecash-general-method-chip.component.html',
	styleUrl: './ecash-general-method-chip.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashGeneralMethodChipComponent {
	public readonly method = input.required<EcashMethod>();
	public readonly detected = input<boolean>(false);

	public readonly open = output<void>();

	public readonly display = computed(() => ECASH_METHOD_DISPLAY[this.method()]);
}
