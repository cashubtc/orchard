/* Core Dependencies */
import {ChangeDetectionStrategy, Component, input} from '@angular/core';
import {toObservable, toSignal} from '@angular/core/rxjs-interop';
/* Vendor Dependencies */
import {interval, map, startWith, switchMap} from 'rxjs';
import {utf8ToBytes} from '@noble/hashes/utils.js';
/* Application Dependencies */
import {UrEncoder} from '@client/modules/ur/classes/ur-encoder.class';

/** Most bytes of the text one frame carries, a size wallet scanners read reliably */
const FRAGMENT_LENGTH = 150;
/** How long each frame shows */
const FRAME_MS = 150;

@Component({
	selector: 'orc-graphic-qr-animated',
	standalone: false,
	templateUrl: './graphic-qr-animated.component.html',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GraphicQrAnimatedComponent {
	public readonly data = input.required<string>();
	public readonly size = input<number>(195);

	/** The text as a UR of its bytes, frame after frame until it changes; upper case fits QR's denser alphanumeric mode */
	public readonly frame = toSignal(
		toObservable(this.data).pipe(
			switchMap((data) => {
				const encoder = new UrEncoder(utf8ToBytes(data), FRAGMENT_LENGTH);
				return interval(FRAME_MS).pipe(
					startWith(0),
					map(() => encoder.nextPart().toUpperCase()),
				);
			}),
		),
		{initialValue: ''},
	);
}
