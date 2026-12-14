import {TestBed} from '@angular/core/testing';
import {MatIconRegistry} from '@angular/material/icon';

import {GraphicService} from './graphic.service';

describe('GraphicService', () => {
	let service: GraphicService;

	beforeEach(() => {
		TestBed.configureTestingModule({});
		service = TestBed.inject(GraphicService);
	});

	it('should be created', () => {
		expect(service).toBeTruthy();
	});

	it('registers the Ark logo for the nav and its outline state', () => {
		const registry = TestBed.inject(MatIconRegistry);
		const add_svg_icon = spyOn(registry, 'addSvgIcon').and.callThrough();
		service.init();
		const names = add_svg_icon.calls.allArgs().map(([name]) => name);
		expect(names).toContain('ark');
		expect(names).toContain('ark_outline');
	});
});
