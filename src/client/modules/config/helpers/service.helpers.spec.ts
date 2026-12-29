/* Core Dependencies */
import {signal} from '@angular/core';
import {TestBed} from '@angular/core/testing';
/* Vendor Dependencies */
import {Subscription} from 'rxjs';
/* Local Dependencies */
import {followService} from './service.helpers';

describe('followService', () => {
	const enabled = signal<boolean>(false);
	const stop = jasmine.createSpy('stop');
	const start = jasmine.createSpy('start').and.callFake(() => new Subscription(stop));

	beforeEach(() => {
		enabled.set(false);
		start.calls.reset();
		stop.calls.reset();
		TestBed.runInInjectionContext(() => followService(enabled, start));
		TestBed.tick();
	});

	it('starts when the flag turns on, stops when it turns off and starts again', () => {
		expect(start).not.toHaveBeenCalled();
		enabled.set(true);
		TestBed.tick();
		expect(start).toHaveBeenCalledTimes(1);
		expect(stop).not.toHaveBeenCalled();
		enabled.set(false);
		TestBed.tick();
		expect(stop).toHaveBeenCalledTimes(1);
		enabled.set(true);
		TestBed.tick();
		expect(start).toHaveBeenCalledTimes(2);
	});

	it('stops when the caller is destroyed', () => {
		enabled.set(true);
		TestBed.tick();
		TestBed.resetTestingModule();
		expect(stop).toHaveBeenCalledTimes(1);
	});
});
