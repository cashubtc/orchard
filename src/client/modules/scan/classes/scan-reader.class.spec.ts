/* Native Dependencies */
import {ScanReaderError} from '@client/modules/scan/classes/scan-reader-error.class';
/* Local Dependencies */
import {ScanReader} from './scan-reader.class';

describe('ScanReader', () => {
	/** A worker that never answers, whose failure the test raises */
	let worker: {onerror: ((event: Event) => void) | null; onmessage: unknown; postMessage: jasmine.Spy; terminate: jasmine.Spy};

	beforeEach(() => {
		worker = {onerror: null, onmessage: null, postMessage: jasmine.createSpy('postMessage'), terminate: jasmine.createSpy('terminate')};
		spyOn(window, 'Worker').and.returnValue(worker as unknown as Worker);
	});

	it('tells its worker where the WebAssembly is, under the page’s base', () => {
		new ScanReader();
		expect(worker.postMessage).toHaveBeenCalledWith({wasm_url: new URL('zxing/zxing_reader.wasm', document.baseURI).href}, []);
	});

	it('fails the read waiting when its worker fails, and every read after', async () => {
		const reader = new ScanReader();
		const waiting = reader.read(new ImageData(1, 1));
		worker.onerror!(new Event('error'));
		await expectAsync(waiting).toBeRejectedWithError(ScanReaderError, 'The QR reader did not load');
		await expectAsync(reader.read(new ImageData(1, 1))).toBeRejectedWithError(ScanReaderError);
	});

	it('fails its first read when its worker failed to load before any read', async () => {
		const reader = new ScanReader();
		worker.onerror!(new Event('error'));
		await expectAsync(reader.read(new ImageData(1, 1))).toBeRejectedWithError(ScanReaderError, 'The QR reader did not load');
	});
});
