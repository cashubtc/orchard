/* Core Dependencies */
import {
	Component,
	EnvironmentInjector,
	Injector,
	ViewContainerRef,
	WritableSignal,
	createEnvironmentInjector,
	signal,
	ChangeDetectionStrategy,
} from '@angular/core';
import {TestBed} from '@angular/core/testing';
/* Vendor Dependencies */
import {Subject} from 'rxjs';
import {MatBottomSheet} from '@angular/material/bottom-sheet';
/* Native Dependencies */
import {FormPanelShellComponent} from '@client/modules/form/components/form-panel-shell/form-panel-shell.component';
/* Local Dependencies */
import {FormPanelService} from './form-panel.service';
import {FormPanelRef} from './form-panel-ref';
import {FORM_PANEL_COMPONENT, FORM_PANEL_DATA} from './form-panel.types';

@Component({selector: 'orc-test-panel', changeDetection: ChangeDetectionStrategy.Eager, template: ''})
class TestPanelComponent {}

describe('FormPanelService', () => {
	let service: FormPanelService;
	let container: jasmine.SpyObj<ViewContainerRef>;
	let bottom_sheet: jasmine.SpyObj<MatBottomSheet>;
	let sheet_dismissed: Subject<void>;
	let sheet_ref: {afterDismissed: () => Subject<void>; dismiss: jasmine.Spy};
	let sheet: WritableSignal<boolean>;

	beforeEach(() => {
		sheet = signal<boolean>(false);
		sheet_dismissed = new Subject<void>();
		sheet_ref = {afterDismissed: () => sheet_dismissed, dismiss: jasmine.createSpy('dismiss')};
		bottom_sheet = jasmine.createSpyObj('MatBottomSheet', ['open']);
		bottom_sheet.open.and.returnValue(sheet_ref as any);
		TestBed.configureTestingModule({
			providers: [{provide: MatBottomSheet, useValue: bottom_sheet}],
		});
		service = TestBed.inject(FormPanelService);
		container = jasmine.createSpyObj('ViewContainerRef', ['clear', 'createComponent'], {injector: TestBed.inject(Injector)});
		service.registerContainer(container, {sheet});
	});

	it('opens panels in the section sidenav while the host wants no sheet, inside the shell that carries their motion', () => {
		const opened = jasmine.createSpy('opened');
		service.afterOpened().subscribe(opened);
		service.open(TestPanelComponent, {data: {amount: 21}});
		const [shell, options] = container.createComponent.calls.mostRecent().args as unknown as [unknown, {injector: Injector}];
		expect(shell).toBe(FormPanelShellComponent);
		expect(options.injector.get(FORM_PANEL_COMPONENT)).toBe(TestPanelComponent);
		expect(opened).toHaveBeenCalled();
		expect(bottom_sheet.open).not.toHaveBeenCalled();
	});

	it('replaces a panel opened over another in place, the sidenav staying open, and puts focus in the new one', () => {
		const closed = jasmine.createSpy('closed');
		service.afterClosed().subscribe(closed);
		const first_closed = jasmine.createSpy('first_closed');
		service.open(TestPanelComponent).afterClosed().subscribe(first_closed);

		const panel = document.createElement('div');
		panel.innerHTML = '<button type="button">Close</button><textarea cdkFocusInitial></textarea>';
		document.body.appendChild(panel);
		container.createComponent.and.returnValue({location: {nativeElement: panel}} as any);
		service.open(TestPanelComponent);
		TestBed.tick();

		expect(first_closed).toHaveBeenCalled();
		expect(closed).not.toHaveBeenCalled();
		expect(service.opened()).toBeTrue();
		expect(document.activeElement).toBe(panel.querySelector('textarea'));
		panel.remove();
	});

	it('opens in a bottom sheet while the host wants one, with the same shell, data and ref', () => {
		sheet.set(true);
		const opened = jasmine.createSpy('opened');
		service.afterOpened().subscribe(opened);
		const ref = service.open(TestPanelComponent, {data: {amount: 21}});
		const [shell, config] = bottom_sheet.open.calls.mostRecent().args;
		const {injector, panelClass} = config!;
		expect(shell as unknown).toBe(FormPanelShellComponent);
		expect(panelClass).toBe('orc-form-sheet');
		expect(injector!.get(FORM_PANEL_COMPONENT)).toBe(TestPanelComponent);
		expect(injector!.get(FORM_PANEL_DATA)).toEqual({amount: 21});
		expect(injector!.get(FormPanelRef)).toBe(ref);
		expect(container.createComponent).not.toHaveBeenCalled();
		expect(opened).not.toHaveBeenCalled();
		expect(service.opened()).toBeTrue();
	});

	it('dismisses the sheet when the panel closes, and closes the panel when the sheet is dismissed', () => {
		sheet.set(true);
		service.open(TestPanelComponent).close('done');
		expect(sheet_ref.dismiss).toHaveBeenCalled();
		expect(service.opened()).toBeFalse();

		const closed = jasmine.createSpy('closed');
		service.open(TestPanelComponent).afterClosed().subscribe(closed);
		sheet_dismissed.next();
		expect(closed).toHaveBeenCalledWith(undefined);
		expect(service.opened()).toBeFalse();
	});

	it('hands back a result the panel set early, however the panel is closed', () => {
		sheet.set(true);
		const ref = service.open(TestPanelComponent);
		const closed = jasmine.createSpy('closed');
		ref.afterClosed().subscribe(closed);
		ref.setResult('issued');
		sheet_dismissed.next();
		expect(closed).toHaveBeenCalledWith('issued');
	});

	it('forgets the host once it is destroyed', () => {
		const host_injector = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
		service.registerContainer(jasmine.createSpyObj('ViewContainerRef', ['clear'], {injector: host_injector}), {sheet});
		host_injector.destroy();
		expect(() => service.open(TestPanelComponent)).toThrowError(/No container registered/);
	});

	it('always uses the sidenav for hosts registered without options', () => {
		sheet.set(true);
		service.registerContainer(container);
		service.open(TestPanelComponent, {data: {}});
		expect(container.createComponent).toHaveBeenCalled();
		expect(bottom_sheet.open).not.toHaveBeenCalled();
	});
});
