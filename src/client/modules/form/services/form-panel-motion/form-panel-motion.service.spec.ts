/* Core Dependencies */
import {ElementRef} from '@angular/core';
import {TestBed} from '@angular/core/testing';
/* Local Dependencies */
import {FormPanelMotionService} from './form-panel-motion.service';

describe('FormPanelMotionService', () => {
	let host: HTMLElement;
	let service: FormPanelMotionService;

	beforeEach(() => {
		host = document.createElement('div');
		host.appendChild(document.createElement('span'));
		document.body.appendChild(host);
		TestBed.configureTestingModule({providers: [FormPanelMotionService, {provide: ElementRef, useValue: new ElementRef(host)}]});
		service = TestBed.inject(FormPanelMotionService);
	});

	afterEach(() => host.remove());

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
});
