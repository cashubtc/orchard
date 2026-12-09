/* Core Dependencies */
import {TestBed} from '@angular/core/testing';
/* Local Dependencies */
import {SettingAppService} from './setting-app.service';

describe('SettingAppService', () => {
	let service: SettingAppService;

	beforeEach(() => {
		TestBed.configureTestingModule({});
		service = TestBed.inject(SettingAppService);
	});

	it('should be created', () => {
		expect(service).toBeTruthy();
	});
});
