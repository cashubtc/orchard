/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Local Dependencies */
import {GraphicAddressComponent} from './graphic-address.component';

describe('GraphicAddressComponent', () => {
	let component: GraphicAddressComponent;
	let fixture: ComponentFixture<GraphicAddressComponent>;

	const groups = (): HTMLElement[] => Array.from(fixture.nativeElement.querySelectorAll('.graphic-address-group'));

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			declarations: [GraphicAddressComponent],
		}).compileComponents();

		fixture = TestBed.createComponent(GraphicAddressComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('address', 'bcrt1qxy2kgdygjrsqtzq');
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('shows the whole address in groups of four, every other group in the alternate colour', () => {
		expect(groups().map((group) => group.textContent)).toEqual(['bcrt', '1qxy', '2kgd', 'ygjr', 'sqtz', 'q']);
		expect(groups().map((group) => group.classList.contains('graphic-address-alt'))).toEqual([false, true, false, true, false, true]);
	});

	it('offers a line break only between groups', () => {
		expect(fixture.nativeElement.querySelectorAll('wbr').length).toBe(groups().length);
		expect(groups().every((group) => group.nextElementSibling?.tagName === 'WBR')).toBeTrue();
	});

	it('copies as one string, with no spaces between the groups', () => {
		expect(fixture.nativeElement.textContent).toBe('bcrt1qxy2kgdygjrsqtzq');
	});
});
