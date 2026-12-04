/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {FormControl} from '@angular/forms';
/* Native Dependencies */
import {OrcEcashGeneralModule} from '@client/modules/ecash/modules/ecash-general/ecash-general.module';
/* Local Dependencies */
import {EcashGeneralPaymentInputComponent} from './ecash-general-payment-input.component';

describe('EcashGeneralPaymentInputComponent', () => {
	let component: EcashGeneralPaymentInputComponent;
	let fixture: ComponentFixture<EcashGeneralPaymentInputComponent>;
	let control: FormControl<string>;

	const text_area = (): HTMLTextAreaElement => fixture.nativeElement.querySelector('textarea');

	beforeEach(async () => {
		control = new FormControl<string>('', {nonNullable: true});
		await TestBed.configureTestingModule({
			imports: [OrcEcashGeneralModule],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashGeneralPaymentInputComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('control', control);
		fixture.componentRef.setInput('label', 'Ecash token');
		fixture.detectChanges();
	});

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
});
