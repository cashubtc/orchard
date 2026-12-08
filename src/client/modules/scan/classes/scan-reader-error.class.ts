/** The QR reader itself failing, told apart from the camera: its worker or WebAssembly didn't load, or a read broke */
export class ScanReaderError extends Error {
	override readonly name = 'ScanReaderError';
}
