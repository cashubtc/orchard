/* Core Dependencies */
import {ElementRef} from '@angular/core';
import {TestBed} from '@angular/core/testing';
/* Local Dependencies */
import {FormPanelMotionService} from './form-panel-motion.service';

describe('FormPanelMotionService', () => {
	let sheet: HTMLElement;
	let host: HTMLElement;
	let service: FormPanelMotionService;

	beforeEach(() => {
		sheet = document.createElement('div');
		sheet.style.cssText = 'height: 100px; overflow-y: auto;';
		host = document.createElement('div');
		host.style.height = '400px';
		host.appendChild(document.createElement('span'));
		sheet.appendChild(host);
		document.body.appendChild(sheet);
		TestBed.configureTestingModule({providers: [FormPanelMotionService, {provide: ElementRef, useValue: new ElementRef(host)}]});
		service = TestBed.inject(FormPanelMotionService);
	});

	afterEach(() => sheet.remove());

	it('sets the direction before the change runs', () => {
		const seen: unknown[] = [];
		service.go('forward', () => seen.push(service.nav()));
		expect(seen).toEqual(['forward']);
	});

	it('jumps a transition still running to its end, leaving endless ones alone', () => {
		const part = host.firstElementChild as HTMLElement;
		const transition = part.animate([{opacity: 0}, {opacity: 1}], {duration: 1000});
		const spinner = part.animate([{opacity: 0}, {opacity: 1}], {duration: 1000, iterations: Infinity});
		service.go('back', () => undefined);
		expect(transition.playState).toBe('finished');
		expect(spinner.playState).toBe('running');
		spinner.cancel();
	});

	it('starts a screen reached forward or back at its top, where a panel scrolling as one was scrolled down', () => {
		sheet.scrollTop = 71;
		service.go('inplace', () => undefined);
		expect(sheet.scrollTop).toBe(71);

		service.go('forward', () => undefined);
		expect(sheet.scrollTop).toBe(0);

		sheet.scrollTop = 71;
		service.go('back', () => undefined);
		expect(sheet.scrollTop).toBe(0);
	});
});
