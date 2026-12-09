/* Core Dependencies */
import {Component, signal, ChangeDetectionStrategy} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Vendor Dependencies */
import {MatBottomSheetRef} from '@angular/material/bottom-sheet';
/* Native Dependencies */
import {OrcFormModule} from '@client/modules/form/form.module';
import {FormPanelRef} from '@client/modules/form/services/form-panel/form-panel-ref';
/* Local Dependencies */
import {FormPanelPickerComponent} from './form-panel-picker.component';

/** A screen that steps away under the list, bound before the list as send-token's is */
@Component({
	selector: 'orc-test-picker-host',
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	template: `
		<div [inert]="picker.covering()"><button type="button" class="opener" (click)="open.set(true)">Mint</button></div>
		<orc-form-panel-picker #picker title="Send from" [open]="open()" (close)="open.set(false)">
			<ng-template><button type="button" class="row" cdkFocusInitial (click)="open.set(false)">Kelp</button></ng-template>
		</orc-form-panel-picker>
	`,
})
class TestPickerHostComponent {
	public readonly open = signal<boolean>(false);
}

describe('FormPanelPickerComponent', () => {
	let component: FormPanelPickerComponent;
	let fixture: ComponentFixture<FormPanelPickerComponent>;
	let closed: jasmine.Spy;

	const configure = async (sheet: boolean) => {
		await TestBed.configureTestingModule({
			declarations: [TestPickerHostComponent],
			imports: [OrcFormModule],
			providers: [
				{provide: FormPanelRef, useValue: {close: jasmine.createSpy('close')}},
				...(sheet ? [{provide: MatBottomSheetRef, useValue: {}}] : []),
			],
		}).compileComponents();

		fixture = TestBed.createComponent(FormPanelPickerComponent);
		component = fixture.componentInstance;
		closed = jasmine.createSpy('close');
		component.close.subscribe(closed);
		fixture.componentRef.setInput('title', 'Send from');
		fixture.componentRef.setInput('caption', 'Balances in SAT.');
		fixture.detectChanges();
	};

	/** Opens or closes the list */
	const setOpen = (open: boolean): void => {
		fixture.componentRef.setInput('open', open);
		fixture.detectChanges();
	};

	afterEach(() => fixture.destroy());

	describe('in a side panel', () => {
		beforeEach(() => configure(false));

		it('should create', () => {
			expect(component).toBeTruthy();
		});

		it('takes the panel while open, covering the screen under it, with its caption and a way back', () => {
			expect(fixture.nativeElement.querySelector('[role="radiogroup"]')).toBeNull();
			expect(component.covering()).toBeFalse();

			setOpen(true);
			expect(component.covering()).toBeTrue();
			expect(fixture.nativeElement.textContent).toContain('Send from');
			expect(fixture.nativeElement.textContent).toContain('Balances in SAT.');
			expect(fixture.nativeElement.querySelector('[role="radiogroup"]').getAttribute('aria-label')).toBe('Send from');

			fixture.nativeElement.querySelector('[aria-label="Back"]').click();
			expect(closed).toHaveBeenCalled();
		});

		it('hands focus back to what opened it once the screen under it is live again', () => {
			const host = TestBed.createComponent(TestPickerHostComponent);
			document.body.appendChild(host.nativeElement);
			host.detectChanges();
			const opener: HTMLButtonElement = host.nativeElement.querySelector('.opener');
			opener.focus();
			opener.click();
			host.detectChanges();
			expect(document.activeElement).toBe(host.nativeElement.querySelector('.row'));

			host.nativeElement.querySelector('.row').click();
			host.detectChanges();
			expect(document.activeElement).toBe(opener);
			host.nativeElement.remove();
			host.destroy();
		});
	});

	describe('in a bottom sheet', () => {
		beforeEach(() => configure(true));

		it('rises as a second sheet while open, closing on Escape or a tap outside', () => {
			setOpen(true);
			expect(fixture.nativeElement.querySelector('[role="radiogroup"]')).toBeNull();
			expect(document.querySelector('.cdk-overlay-container [role="dialog"]')?.getAttribute('aria-label')).toBe('Send from');

			document.body.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));
			(document.querySelector('.cdk-overlay-backdrop') as HTMLElement).click();
			expect(closed).toHaveBeenCalledTimes(2);

			setOpen(false);
			const sheet = document.querySelector('.cdk-overlay-container [role="dialog"]');
			expect(sheet?.classList).toContain('orc-motion-sheet-closing');
			expect(getComputedStyle(sheet!.parentElement!).pointerEvents).toBe('none');

			sheet?.dispatchEvent(new AnimationEvent('animationend'));
			expect(document.querySelector('.cdk-overlay-container [role="dialog"]')).toBeNull();
		});
	});
});
