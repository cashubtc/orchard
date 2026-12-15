/* Core Dependencies */
import {
	ChangeDetectionStrategy,
	Component,
	DestroyRef,
	ElementRef,
	NgZone,
	afterNextRender,
	inject,
	output,
	signal,
	viewChild,
} from '@angular/core';
/* Native Dependencies */
import {ScanService} from '@client/modules/scan/services/scan/scan.service';
import {ScanReader} from '@client/modules/scan/classes/scan-reader.class';
import {ScanAssembler} from '@client/modules/scan/classes/scan-assembler.class';
import {getScanProblem, isSameScanProgress} from '@client/modules/scan/helpers/scan.helpers';
import {ScanProblem, ScanProgress} from '@client/modules/scan/types/scan.types';

/** What the frame shows in place of the camera, and whether asking again can help */
type ScanProblemDisplay = {
	icon: string;
	title: string;
	text: string;
	retry: boolean;
};

const SCAN_PROBLEM_DISPLAY: Readonly<Record<ScanProblem, ScanProblemDisplay>> = {
	denied: {
		icon: 'no_photography',
		title: 'Camera access is blocked',
		text: 'Allow the camera for this site in your browser settings, then try again.',
		retry: true,
	},
	missing: {icon: 'videocam_off', title: 'No camera found', text: 'This device has no camera to scan with.', retry: false},
	unavailable: {
		icon: 'videocam_off',
		title: 'Camera didn’t start',
		text: 'Close other apps using the camera, then try again.',
		retry: true,
	},
	reader: {
		icon: 'error',
		title: 'Scanner didn’t load',
		text: 'Check your connection or reload the page, then try again.',
		retry: true,
	},
};

/** Most pixels a side of the frame the reader gets; more slows each read without reading denser codes */
const FRAME_SIDE = 1024;
/** Least time between reads, about 15 a second: each 150 ms part of an animated code is still read twice, for less work per second */
const READ_GAP_MS = 66;

@Component({
	selector: 'orc-scan-view',
	standalone: false,
	templateUrl: './scan-view.component.html',
	styleUrl: './scan-view.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScanViewComponent {
	private readonly scanService = inject(ScanService);
	private readonly zone = inject(NgZone);
	private readonly destroy_ref = inject(DestroyRef);

	/** The text of the first code read whole: a plain one at once, an animated one once every part is in */
	public readonly read = output<string>();

	/** Why the view can't scan, as the frame shows it */
	public readonly problem = signal<ScanProblemDisplay | null>(null);
	/** How far an animated code has been read, while one is; it changes only as parts land */
	public readonly progress = signal<ScanProgress | null>(null, {equal: isSameScanProgress});

	private readonly codes = new ScanAssembler();
	private stream: MediaStream | null = null;
	private reader: ScanReader | null = null;

	private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');

	constructor() {
		afterNextRender(() => this.start());
		this.destroy_ref.onDestroy(() => this.stop());
	}

	/* *******************************************************
		Camera
	******************************************************** */

	/** Loads the reader while the camera opens, then reads its frames until a code is read whole, outside Angular's zone so frames don't check the page; a camera or reader that fails shows why */
	public async start(): Promise<void> {
		this.problem.set(null);
		const reader = new ScanReader();
		this.reader = reader;
		const video = this.video().nativeElement;
		try {
			this.stream = await this.scanService.open();
			if (this.destroy_ref.destroyed) return this.stop();
			video.srcObject = this.stream;
			await video.play();
		} catch (error) {
			return this.fail(error);
		}
		this.zone.runOutsideAngular(() => this.scan(video, reader).catch((error: unknown) => this.fail(error)));
	}

	/** Reads a new camera frame once the last read is done and READ_GAP_MS has passed since it */
	private async scan(video: HTMLVideoElement, reader: ScanReader): Promise<void> {
		const canvas = document.createElement('canvas');
		const context = canvas.getContext('2d', {willReadFrequently: true})!;
		let last_read = -READ_GAP_MS;
		while (this.reader === reader) {
			const now = await new Promise<number>((resolve) => video.requestVideoFrameCallback(resolve));
			if (this.reader !== reader) return;
			if (now - last_read < READ_GAP_MS) continue;
			last_read = now;
			const texts = await reader.read(this.capture(video, canvas, context));
			if (this.reader === reader) texts.forEach((text) => this.onText(text));
		}
	}

	/** The square in the middle of the camera's frame, as the view shows it, at most FRAME_SIDE across */
	private capture(video: HTMLVideoElement, canvas: HTMLCanvasElement, context: CanvasRenderingContext2D): ImageData {
		const {videoWidth: width, videoHeight: height} = video;
		const side = Math.min(width, height);
		const size = Math.min(side, FRAME_SIDE);
		if (canvas.width !== size) canvas.width = canvas.height = size;
		context.drawImage(video, (width - side) / 2, (height - side) / 2, side, side, 0, 0, size, size);
		return context.getImageData(0, 0, size, size);
	}

	/** Stops reading and lets go of the camera */
	private stop(): void {
		this.reader?.close();
		this.reader = null;
		this.stream?.getTracks().forEach((track) => track.stop());
		this.stream = null;
	}

	/** Lets go of the camera, showing why it can't scan; a failure other than a blocked or missing camera is logged for an issue report, and none is once the view has closed */
	private fail(error: unknown): void {
		this.stop();
		if (this.destroy_ref.destroyed) return;
		const problem = getScanProblem(error);
		if (problem === 'unavailable' || problem === 'reader') console.error(error);
		this.problem.set(SCAN_PROBLEM_DISPLAY[problem]);
	}

	/* *******************************************************
		Codes
	******************************************************** */

	/** Hands on a code once read whole; until then, shows how far an animated one has come */
	private onText(text: string): void {
		const code = this.codes.add(text);
		if (code !== null) return this.finish(code);
		this.progress.set(this.codes.progress);
	}

	/** Hands the text on, reading no more */
	private finish(text: string): void {
		this.stop();
		this.read.emit(text);
	}
}
