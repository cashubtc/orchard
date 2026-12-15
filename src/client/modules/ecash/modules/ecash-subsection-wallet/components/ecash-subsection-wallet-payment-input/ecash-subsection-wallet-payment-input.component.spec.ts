/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {FormControl} from '@angular/forms';
/* Vendor Dependencies */
import {MatBottomSheetRef} from '@angular/material/bottom-sheet';
/* Application Dependencies */
import {ScanService} from '@client/modules/scan/services/scan/scan.service';
/* Native Dependencies */
import {OrcEcashSubsectionWalletModule} from '@client/modules/ecash/modules/ecash-subsection-wallet/ecash-subsection-wallet.module';
/* Local Dependencies */
import {EcashSubsectionWalletPaymentInputComponent} from './ecash-subsection-wallet-payment-input.component';

describe('EcashSubsectionWalletPaymentInputComponent', () => {
	let component: EcashSubsectionWalletPaymentInputComponent;
	let fixture: ComponentFixture<EcashSubsectionWalletPaymentInputComponent>;
	let control: FormControl<string>;

	const text_area = (): HTMLTextAreaElement => fixture.nativeElement.querySelector('textarea');
	const scan_button = (): HTMLButtonElement | null => fixture.nativeElement.querySelector('button[aria-label="Scan QR code"]');

	/** Renders the field in a side panel, or in a bottom sheet on a browser that can scan or not */
	const configure = async (sheet: boolean): Promise<void> => {
		control = new FormControl<string>('', {nonNullable: true});
		await TestBed.configureTestingModule({
			imports: [OrcEcashSubsectionWalletModule],
			providers: [
				{provide: ScanService, useValue: {available: () => Promise.resolve(camera)}},
				...(sheet ? [{provide: MatBottomSheetRef, useValue: {}}] : []),
			],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashSubsectionWalletPaymentInputComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('control', control);
		fixture.componentRef.setInput('label', 'Ecash token');
		fixture.detectChanges();
		await fixture.whenStable();
		fixture.detectChanges();
	};

	let in_sheet = false;
	let camera = true;

	beforeEach(() => configure(in_sheet));

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('grows to four rows, then fades the bottom while more is below and the top once scrolled down', () => {
		expect(component.max_rows()).toBe(4);
		control.setValue('cashuB'.padEnd(2000, 'x'));
		fixture.detectChanges();
		expect(component.fade_bottom()).toBeTrue();
		expect(component.fade_top()).toBeFalse();

		text_area().scrollTop = text_area().scrollHeight;
		component.measure();
		expect(component.fade_top()).toBeTrue();
		expect(component.fade_bottom()).toBeFalse();
	});

	it('keeps to one unbroken line while compact, faded at the end it runs past, and grows back once it isn’t', () => {
		control.setValue('lno1'.padEnd(400, 'q'));
		fixture.detectChanges();
		const tall = text_area().clientHeight;

		fixture.componentRef.setInput('compact', true);
		fixture.detectChanges();
		expect(component.max_rows()).toBe(1);
		expect(text_area().clientHeight).toBeLessThan(tall);
		expect(text_area().value.length).toBe(400);
		expect([component.fade_end(), component.fade_start(), component.fade_bottom()]).toEqual([true, false, false]);

		text_area().scrollLeft = text_area().scrollWidth;
		component.measure();
		expect([component.fade_end(), component.fade_start()]).toEqual([false, true]);
		component.onBlur();
		expect(text_area().scrollLeft).toBe(0);

		fixture.componentRef.setInput('compact', false);
		fixture.detectChanges();
		expect(text_area().clientHeight).toBe(tall);
	});

	it('shows the string from its start again on leaving the field', () => {
		control.setValue('cashuB'.padEnd(2000, 'x'));
		fixture.detectChanges();
		text_area().scrollTop = text_area().scrollHeight;
		component.onBlur();
		expect(text_area().scrollTop).toBe(0);
		expect(component.fade_top()).toBeFalse();
	});

	it('counts the characters while focused', () => {
		control.setValue('cashuB');
		text_area().dispatchEvent(new Event('focus'));
		fixture.detectChanges();
		expect(fixture.nativeElement.textContent).toContain('6 characters');
	});

	it('shows the error it is given under the field, with the control untouched and valid, until it is cleared', () => {
		fixture.componentRef.setInput('error', 'That is not an ecash token.');
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('mat-error')?.textContent).toContain('That is not an ecash token.');
		expect(control.valid).toBeTrue();

		fixture.componentRef.setInput('error', null);
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('mat-error')).toBeNull();
	});

	it('keeps Enter from breaking the line, and clears the field from its cancel', () => {
		const enter = new KeyboardEvent('keydown', {key: 'Enter', cancelable: true});
		text_area().dispatchEvent(enter);
		expect(enter.defaultPrevented).toBeTrue();

		control.setValue('cashuB');
		component.onCancel(new Event('click'));
		expect(control.value).toBe('');
	});

	it('leaves scanning to phones, offering no scan in a side panel', () => {
		expect(scan_button()).toBeNull();
	});

	describe('in a bottom sheet', () => {
		beforeAll(() => (in_sheet = true));
		afterAll(() => (in_sheet = false));

		it('asks to scan a code into the field, filled or not', () => {
			const scans = jasmine.createSpy('scan');
			component.scan.subscribe(scans);
			scan_button()!.click();
			expect(scans).toHaveBeenCalledTimes(1);

			control.setValue('cashuB');
			fixture.detectChanges();
			expect(scan_button()).not.toBeNull();
		});

		it('takes focus back on its scan button as the camera closes', () => {
			component.focusScan();
			expect(document.activeElement).toBe(scan_button());
		});

		describe('on a browser that can’t scan', () => {
			beforeAll(() => (camera = false));
			afterAll(() => (camera = true));

			it('offers no scan', () => {
				expect(scan_button()).toBeNull();
			});
		});
	});
});
