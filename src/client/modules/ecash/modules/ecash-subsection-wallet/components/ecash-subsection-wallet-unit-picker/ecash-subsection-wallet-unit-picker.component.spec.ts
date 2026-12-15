/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Vendor Dependencies */
import {MatBottomSheetRef} from '@angular/material/bottom-sheet';
/* Native Dependencies */
import {OrcEcashSubsectionWalletModule} from '@client/modules/ecash/modules/ecash-subsection-wallet/ecash-subsection-wallet.module';
/* Local Dependencies */
import {EcashSubsectionWalletUnitPickerComponent} from './ecash-subsection-wallet-unit-picker.component';

describe('EcashSubsectionWalletUnitPickerComponent', () => {
	let component: EcashSubsectionWalletUnitPickerComponent;
	let fixture: ComponentFixture<EcashSubsectionWalletUnitPickerComponent>;

	const options = (): HTMLButtonElement[] => Array.from(document.querySelectorAll('.cdk-overlay-container [role="radio"]'));

	/** Opens the list, which rises once the view updates */
	const open = (): void => {
		component.onOpen();
		fixture.detectChanges();
	};

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcEcashSubsectionWalletModule],
			providers: [{provide: MatBottomSheetRef, useValue: {}}],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashSubsectionWalletUnitPickerComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('chips', [
			{unit: 'sat', amount: 601},
			{unit: 'usd', amount: 4678},
		]);
		fixture.componentRef.setInput('selected', 'sat');
		fixture.componentRef.setInput('title', 'Issue in');
		fixture.detectChanges();
	});

	afterEach(() => fixture.destroy());

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('lists the units over the page, the selected one checked', () => {
		open();
		expect(component.is_open()).toBeTrue();
		expect(options().map((option) => option.getAttribute('aria-checked'))).toEqual(['true', 'false']);
	});

	it('closes on Escape or a tap outside', () => {
		open();
		document.body.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));
		expect(component.is_open()).toBeFalse();
		fixture.detectChanges();

		open();
		Array.from(document.querySelectorAll<HTMLElement>('.cdk-overlay-backdrop')).at(-1)?.click();
		expect(component.is_open()).toBeFalse();
	});

	it('takes its list away with it when destroyed while open', () => {
		open();
		fixture.destroy();
		expect(options().length).toBe(0);
	});

	it('picks a unit and closes', () => {
		const picked = jasmine.createSpy('select');
		component.select.subscribe(picked);
		open();

		options()[1].click();
		fixture.detectChanges();
		expect(picked).toHaveBeenCalledWith('usd');
		expect(component.is_open()).toBeFalse();

		document.querySelector('.form-panel-picker-sheet')?.dispatchEvent(new AnimationEvent('animationend'));
		expect(options().length).toBe(0);
	});
});
