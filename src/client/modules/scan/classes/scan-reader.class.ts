/* Native Dependencies */
import {ScanReaderError} from '@client/modules/scan/classes/scan-reader-error.class';
import {ScanWorkerReply, ScanWorkerRequest} from '@client/modules/scan/types/scan.types';

/** Where the build puts the reader's WebAssembly (angular.json assets), under the page's base like every asset */
const SCAN_WASM_PATH = 'zxing/zxing_reader.wasm';

/** A QR reader in a worker, loading as soon as it's made: one frame at a time, so a slow read never queues frames behind it */
export class ScanReader {
	private readonly worker = new Worker(new URL('../workers/scan.worker', import.meta.url), {type: 'module'});
	/** Why the worker can't read, once it failed */
	private failure: ScanReaderError | null = null;
	/** Fails the read waiting on the worker */
	private reject: ((error: ScanReaderError) => void) | null = null;

	/** A worker that doesn't load fails at once, before any read, so it's heard from the start */
	constructor() {
		this.worker.onerror = (event: ErrorEvent): void => this.fail(new ScanReaderError(event.message || 'The QR reader did not load'));
		this.post({wasm_url: new URL(SCAN_WASM_PATH, document.baseURI).href});
	}

	/** The texts of the codes in a frame, whose pixels move to the worker; a worker that failed fails it */
	public read(image: ImageData): Promise<string[]> {
		if (this.failure) return Promise.reject(this.failure);
		return new Promise((resolve, reject) => {
			this.reject = reject;
			this.worker.onmessage = ({data}: MessageEvent<ScanWorkerReply>): void =>
				'error' in data ? reject(new ScanReaderError(data.error)) : resolve(data.texts);
			this.post({image}, [image.data.buffer]);
		});
	}

	/** Stops the worker */
	public close(): void {
		this.worker.terminate();
	}

	/** Holds the worker's failure for every read from now, failing the one waiting */
	private fail(error: ScanReaderError): void {
		this.failure = error;
		this.reject?.(error);
	}

	/** Sends the worker a request, handing over the buffers named rather than copying them */
	private post(request: ScanWorkerRequest, transfer: Transferable[] = []): void {
		this.worker.postMessage(request, transfer);
	}
}
