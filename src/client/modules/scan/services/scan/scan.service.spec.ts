/* Core Dependencies */
import {TestBed} from '@angular/core/testing';
/* Local Dependencies */
import {ScanService} from './scan.service';

describe('ScanService', () => {
	let service: ScanService;

	beforeEach(() => {
		TestBed.configureTestingModule({});
		service = TestBed.inject(ScanService);
	});

	it('should be created', () => {
		expect(service).toBeTruthy();
	});

	it('scans only with a camera to scan with', async () => {
		const devices = spyOn(navigator.mediaDevices, 'enumerateDevices');
		devices.and.resolveTo([{kind: 'audioinput'} as MediaDeviceInfo]);
		expect(await service.available()).toBeFalse();
		devices.and.resolveTo([{kind: 'audioinput'} as MediaDeviceInfo, {kind: 'videoinput'} as MediaDeviceInfo]);
		expect(await service.available()).toBeTrue();
		devices.and.rejectWith(new DOMException('', 'NotAllowedError'));
		expect(await service.available()).toBeFalse();
	});

	it('asks for the back camera, without sound', () => {
		const ask = spyOn(navigator.mediaDevices, 'getUserMedia').and.resolveTo(new MediaStream());
		service.open();
		expect(ask).toHaveBeenCalledWith({audio: false, video: {facingMode: {ideal: 'environment'}}});
	});
});
