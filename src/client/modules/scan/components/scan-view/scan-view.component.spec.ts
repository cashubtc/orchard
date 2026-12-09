/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Vendor Dependencies */
import {utf8ToBytes} from '@noble/hashes/utils.js';
/* Application Dependencies */
import {UrEncoder} from '@client/modules/ur/classes/ur-encoder.class';
import {encodeQrMatrix} from '@client/modules/graphic/helpers/graphic-qr.helpers';
/* Native Dependencies */
import {OrcScanModule} from '@client/modules/scan/scan.module';
import {ScanService} from '@client/modules/scan/services/scan/scan.service';
import {ScanReader} from '@client/modules/scan/classes/scan-reader.class';
import {ScanReaderError} from '@client/modules/scan/classes/scan-reader-error.class';
/* Local Dependencies */
import {ScanViewComponent} from './scan-view.component';

describe('ScanViewComponent', () => {
	let component: ScanViewComponent;
	let fixture: ComponentFixture<ScanViewComponent>;
	let open: jasmine.Spy<() => Promise<MediaStream>>;
	let reads: string[];

	/** A camera filmed off a canvas, showing a QR code of the text, or nothing */
	function makeCamera(text: string | null): MediaStream {
		const matrix = text ? encodeQrMatrix(text, 'medium') : [];
		const scale = 8;
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = ((matrix?.length ?? 0) + 8) * scale;
		const context = canvas.getContext('2d')!;
		context.fillStyle = '#fff';
		context.fillRect(0, 0, canvas.width, canvas.height);
		context.fillStyle = '#000';
		matrix?.forEach((row, y) => row.forEach((dark, x) => dark && context.fillRect((x + 4) * scale, (y + 4) * scale, scale, scale)));
		const stream = canvas.captureStream(10);
		const redraw = setInterval(() => context.fillRect(0, 0, 1, 1), 50);
		stream.getVideoTracks()[0].addEventListener('ended', () => clearInterval(redraw));
		return stream;
	}

	/** Waits until a condition holds, or gives up */
	async function waitFor(done: () => boolean, within_ms: number): Promise<void> {
		for (let waited = 0; waited < within_ms && !done(); waited += 50) await new Promise((resolve) => setTimeout(resolve, 50));
	}

	/** Waits for the view to hand on a read, or gives up */
	async function nextRead(within_ms: number): Promise<string | undefined> {
		await waitFor(() => reads.length > 0, within_ms);
		return reads[0];
	}

	/** Renders the view on a camera that opens as given */
	async function render(camera: () => Promise<MediaStream>): Promise<void> {
		open = jasmine.createSpy('open').and.callFake(camera);
		await TestBed.configureTestingModule({
			imports: [OrcScanModule],
			providers: [{provide: ScanService, useValue: {open}}],
		}).compileComponents();
		fixture = TestBed.createComponent(ScanViewComponent);
		component = fixture.componentInstance;
		reads = [];
		component.read.subscribe((text) => reads.push(text));
		fixture.detectChanges();
		await fixture.whenStable();
	}

	afterEach(() => fixture.destroy());

	it('reads a QR code off the camera in its worker, then lets the camera go', async () => {
		const camera = makeCamera('lnbc1scannedinvoice');
		await render(() => Promise.resolve(camera));
		expect(component).toBeTruthy();
		expect(await nextRead(4000)).toBe('lnbc1scannedinvoice');
		expect(camera.getVideoTracks()[0].readyState).toBe('ended');
	});

	it('lights a segment for each part of an animated code as it lands, then hands on its whole text', async () => {
		const text = 'cashuB'.padEnd(400, 'x');
		const encoder = new UrEncoder(utf8ToBytes(text), 150);
		const parts = Array.from({length: encoder.parts}, () => encoder.nextPart().toUpperCase());
		let release!: (texts: string[]) => void;
		const held = new Promise<string[]>((resolve) => (release = resolve));
		const read = spyOn(ScanReader.prototype, 'read').and.returnValues(Promise.resolve([parts[0]]), held);
		await render(() => Promise.resolve(makeCamera(null)));
		await waitFor(() => read.calls.count() >= 2, 4000);
		fixture.detectChanges();
		const lit = (): boolean[] =>
			Array.from<Element>(fixture.nativeElement.querySelectorAll('.graphic-segments-part')).map((part) =>
				part.classList.contains('lit'),
			);
		expect(lit()).toEqual([true, false, false]);
		expect(reads).toEqual([]);

		release([parts[2], parts[1]]);
		expect(await nextRead(4000)).toBe(text);
	});

	it('says when the reader itself didn’t load, logging why for an issue report', async () => {
		const logged = spyOn(console, 'error');
		spyOn(ScanReader.prototype, 'read').and.rejectWith(new ScanReaderError('Aborted(CompileError)'));
		await render(() => Promise.resolve(makeCamera(null)));
		await waitFor(() => component.problem() !== null, 4000);
		fixture.detectChanges();
		expect(fixture.nativeElement.textContent).toContain('Scanner didn’t load');
		expect(fixture.nativeElement.textContent).toContain('Try again');
		expect(logged).toHaveBeenCalled();
	});

	it('shows why the camera can’t scan, offering to try again only where that can help', async () => {
		await render(() => Promise.reject(new DOMException('', 'NotAllowedError')));
		fixture.detectChanges();
		expect(fixture.nativeElement.textContent).toContain('Camera access is blocked');
		const retry: HTMLButtonElement = fixture.nativeElement.querySelector('button');
		expect(retry.textContent).toContain('Try again');

		open.and.rejectWith(new DOMException('', 'NotFoundError'));
		retry.click();
		await fixture.whenStable();
		fixture.detectChanges();
		expect(open).toHaveBeenCalledTimes(2);
		expect(fixture.nativeElement.textContent).toContain('No camera found');
		expect(fixture.nativeElement.querySelector('button')).toBeNull();
	});

	it('lets the camera go when it closes', async () => {
		const camera = makeCamera(null);
		await render(() => Promise.resolve(camera));
		fixture.destroy();
		expect(camera.getVideoTracks()[0].readyState).toBe('ended');
	});
});
