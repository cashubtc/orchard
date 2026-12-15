/* Core Dependencies */
import {ComponentFixture, TestBed, fakeAsync, tick} from '@angular/core/testing';
import {ComponentRef} from '@angular/core';
/* Native Dependencies */
import {OrcSettingsSubsectionDeviceModule} from '@client/modules/settings/modules/settings-subsection-device/settings-subsection-device.module';
import {SettingDeviceService} from '@client/modules/settings/services/setting-device/setting-device.service';
/* Local Dependencies */
import {SettingsSubsectionDeviceTimezoneComponent} from './settings-subsection-device-timezone.component';

describe('SettingsSubsectionDeviceTimezoneComponent', () => {
	let component: SettingsSubsectionDeviceTimezoneComponent;
	let componentRef: ComponentRef<SettingsSubsectionDeviceTimezoneComponent>;
	let fixture: ComponentFixture<SettingsSubsectionDeviceTimezoneComponent>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcSettingsSubsectionDeviceModule],
		}).compileComponents();

		fixture = TestBed.createComponent(SettingsSubsectionDeviceTimezoneComponent);
		component = fixture.componentInstance;
		componentRef = fixture.componentRef;

		component.timezone = {tz: 'America/New_York'};
		component.loading = false;
		componentRef.setInput('locale', 'en-US');

		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('re-renders the example in a new timezone within the same second', fakeAsync(() => {
		const timezone_spy = spyOn(TestBed.inject(SettingDeviceService), 'getTimezone').and.returnValue('America/New_York');
		const example: HTMLElement = fixture.nativeElement.querySelector('.w-min-12');
		// Draw the example in New York at the frozen second
		component.unix_timestamp_seconds.set(0);
		fixture.detectChanges();
		component.unix_timestamp_seconds.set(Math.floor(Date.now() / 1000));
		fixture.detectChanges();
		const before = example.textContent?.trim();

		timezone_spy.and.returnValue('Pacific/Auckland');
		componentRef.setInput('timezone', {tz: 'Pacific/Auckland'});
		fixture.detectChanges();
		tick();
		fixture.detectChanges();

		expect(example.textContent?.trim()).not.toBe(before);
	}));
});
