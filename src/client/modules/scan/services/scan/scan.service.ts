/* Core Dependencies */
import {Injectable} from '@angular/core';

@Injectable({
	providedIn: 'root',
})
export class ScanService {
	/** Whether this browser can scan: a secure page, camera access, frame by frame video, workers and WebAssembly, and a camera to use */
	public async available(): Promise<boolean> {
		const supported =
			window.isSecureContext &&
			typeof navigator.mediaDevices?.getUserMedia === 'function' &&
			'requestVideoFrameCallback' in HTMLVideoElement.prototype &&
			typeof Worker === 'function' &&
			typeof WebAssembly === 'object';
		if (!supported) return false;
		const devices = await navigator.mediaDevices.enumerateDevices().catch((): MediaDeviceInfo[] => []);
		return devices.some((device) => device.kind === 'videoinput');
	}

	/** Opens the camera, the back one where there is one */
	public open(): Promise<MediaStream> {
		return navigator.mediaDevices.getUserMedia({audio: false, video: {facingMode: {ideal: 'environment'}}});
	}
}
