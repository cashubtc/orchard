/* Core Dependencies */
import {ChangeDetectionStrategy, Component, computed, input} from '@angular/core';

@Component({
	selector: 'orc-graphic-segments',
	standalone: false,
	templateUrl: './graphic-segments.component.html',
	styleUrl: './graphic-segments.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GraphicSegmentsComponent {
	public readonly count = input.required<number>();
	/** The segments filled in, by index */
	public readonly lit = input<number[]>([]);

	/** Whether each segment is filled in, in order */
	public readonly segments = computed(() => {
		const lit = new Set(this.lit());
		return Array.from({length: this.count()}, (_, index) => lit.has(index));
	});
}
