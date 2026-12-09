/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {FormControl} from '@angular/forms';
/* Vendor Dependencies */
import {MatBottomSheetRef} from '@angular/material/bottom-sheet';
/* Native Dependencies */
import {OrcEcashSubsectionWalletModule} from '@client/modules/ecash/modules/ecash-subsection-wallet/ecash-subsection-wallet.module';
/* Local Dependencies */
import {EcashSubsectionWalletAmountComponent} from './ecash-subsection-wallet-amount.component';

describe('EcashSubsectionWalletAmountComponent', () => {
	let component: EcashSubsectionWalletAmountComponent;
	let fixture: ComponentFixture<EcashSubsectionWalletAmountComponent>;
	let control: FormControl<number | null>;

	const note = (): string => fixture.nativeElement.querySelector('.ecash-amount-note').textContent.replace(/\s+/g, '');

	/** Switches to usd as a parent does: the unit, its limits in cents, and a cleared amount */
	const toUsd = (): void => {
		fixture.componentRef.setInput('unit', 'usd');
		fixture.componentRef.setInput('limits', {min: 100, max: 500000});
		control.reset();
		fixture.detectChanges();
	};

	const configure = async (sheet: boolean) => {
		control = new FormControl<number | null>(null);
		await TestBed.configureTestingModule({
			imports: [OrcEcashSubsectionWalletModule],
			providers: sheet ? [{provide: MatBottomSheetRef, useValue: {}}] : [],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashSubsectionWalletAmountComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('control', control);
		fixture.componentRef.setInput('unit', 'sat');
		fixture.componentRef.setInput('limits', {min: 1, max: 500000});
		fixture.componentRef.setInput('chips', [
			{unit: 'sat', amount: 601},
			{unit: 'usd', amount: 0},
		]);
		fixture.detectChanges();
	};

	let in_sheet = false;

	beforeEach(() => configure(in_sheet));

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('builds the amount from keys at the unit precision, and shows an amount the parent sets or clears', () => {
		for (const key of ['2', '1', '.']) component.onKey(key);
		expect(component.text()).toBe('21');
		expect(control.value).toBe(21);
		control.setValue(2100);
		expect(component.text()).toBe('2100');

		toUsd();
		expect(component.text()).toBe('');
		for (const key of ['1', '2', '.', '5', '0', '9']) component.onKey(key);
		expect(component.text()).toBe('12.50');
		expect(control.value).toBe(12.5);
		component.onKey('backspace');
		component.onKey('backspace');
		expect(control.value).toBe(12);
	});

	it('replaces the amount with pasted text, held to the unit precision', () => {
		toUsd();
		component.onReplace('12.509');
		expect(component.text()).toBe('12.50');
	});

	it('rejects digits past the unit precision, and warns of the limits once an edit breaches them', () => {
		control.setValue(2.5);
		fixture.detectChanges();
		expect(control.errors).toEqual({orchardDecimals: {decimals: 0}});
		expect(note()).toBe('');

		control.reset();
		for (const key of ['6', '0', '0', '0', '0', '0']) component.onKey(key);
		fixture.detectChanges();
		expect(note()).toBe('Cannotbegreaterthan₿500,000');

		toUsd();
		for (const key of ['0', '.', '5']) component.onKey(key);
		fixture.detectChanges();
		expect(note()).toContain('Mustbeatleast');
	});

	it('shows a small amount the parent sets in plain notation, never as 9.9e-7', () => {
		fixture.componentRef.setInput('unit', 'btc');
		fixture.detectChanges();
		control.setValue(0.00000099);
		expect(component.text()).toBe('0.00000099');
	});

	it('ignores keys while disabled', () => {
		fixture.componentRef.setInput('disabled', true);
		component.onKey('5');
		component.onReplace('21');
		expect(component.text()).toBe('');
	});

	it('is typed into on desktop, under a label, with the unit chips passing a pick up', () => {
		const picked = jasmine.createSpy('picked');
		component.pick.subscribe(picked);
		expect(fixture.nativeElement.textContent).toContain('Amount');
		expect(fixture.nativeElement.querySelector('input')).not.toBeNull();
		fixture.nativeElement.querySelectorAll('orc-cashu-unit-chips button')[1].click();
		expect(picked).toHaveBeenCalledWith('usd');
	});

	describe('in a bottom sheet', () => {
		beforeAll(() => (in_sheet = true));
		afterAll(() => (in_sheet = false));

		it('leaves typing, the label and the unit choice to the sheet', () => {
			expect(fixture.nativeElement.querySelector('input')).toBeNull();
			expect(fixture.nativeElement.textContent).not.toContain('Amount');
			expect(fixture.nativeElement.querySelector('orc-cashu-unit-chips')).toBeNull();
		});
	});
});
