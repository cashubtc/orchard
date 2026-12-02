/* Core Dependencies */
import {ChangeDetectionStrategy, Component, computed, input} from '@angular/core';
import {toObservable, toSignal} from '@angular/core/rxjs-interop';
/* Vendor Dependencies */
import {EMPTY, interval, map, startWith, switchMap} from 'rxjs';
import {utf8ToBytes} from '@noble/hashes/utils.js';
/* Application Dependencies */
import {UrEncoder} from '@client/modules/ur/classes/ur-encoder.class';

/** One frame: the code to show, and which of the message's parts it carries */
type QrAnimatedFrame = {
	data: string;
	part: number;
	parts: number;
};

/** Most bytes of the text one frame carries, a size wallet scanners read reliably */
const FRAGMENT_LENGTH = 150;
/** How long each frame shows */
const FRAME_MS = 150;

@Component({
	selector: 'orc-graphic-qr-animated',
	standalone: false,
	templateUrl: './graphic-qr-animated.component.html',
	styleUrl: './graphic-qr-animated.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GraphicQrAnimatedComponent {
	public readonly data = input.required<string>();
	public readonly size = input<number>(195);
	/** Holds the frame showing, encoding nothing more until it plays again */
	public readonly paused = input<boolean>(false);

	/** The text as a UR of its bytes, frame after frame until it changes; upper case fits QR's denser alphanumeric mode */
	public readonly frame = toSignal(
		toObservable(this.data).pipe(
			switchMap((data) => {
				const encoder = new UrEncoder(utf8ToBytes(data), FRAGMENT_LENGTH);
				return this.paused$.pipe(
					switchMap((paused) => (paused ? EMPTY : interval(FRAME_MS).pipe(startWith(0)))),
					map((): QrAnimatedFrame => ({data: encoder.nextPart().toUpperCase(), part: encoder.part, parts: encoder.parts})),
				);
			}),
		),
		{initialValue: null},
	);

	/** One segment per part, for the bar under the code */
	public readonly segments = computed(() => Array.from({length: this.parts()}, (_, index) => index));

	private readonly parts = computed(() => this.frame()?.parts ?? 0);

	private readonly paused$ = toObservable(this.paused);
}
