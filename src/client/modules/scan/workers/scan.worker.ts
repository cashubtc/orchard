/// <reference lib="webworker" />

/* Vendor Dependencies */
import {prepareZXingModule, readBarcodes} from 'zxing-wasm/reader';
/* Native Dependencies */
import type {ScanWorkerReply, ScanWorkerRequest} from '@client/modules/scan/types/scan.types';

/** Loads the reader at once from where the page serves it, rather than zxing's default CDN; then reads the QR codes in each frame, off the page's thread */
addEventListener('message', ({data}: MessageEvent<ScanWorkerRequest>) => {
	if ('wasm_url' in data) return void loadReader(data.wasm_url);
	readBarcodes(data.image, {formats: ['QRCode'], maxNumberOfSymbols: 1}).then(
		(results) => reply({texts: results.filter((result) => result.isValid).map((result) => result.text)}),
		(error: unknown) => reply({error: error instanceof Error ? error.message : String(error)}),
	);
});

/** Starts loading the reader while the camera opens; a load that fails is reported by the first read */
function loadReader(wasm_url: string): void {
	prepareZXingModule({overrides: {locateFile: (): string => wasm_url}, fireImmediately: true}).catch(() => undefined);
}

/** Sends a frame's reading back to the page */
function reply(message: ScanWorkerReply): void {
	postMessage(message);
}
