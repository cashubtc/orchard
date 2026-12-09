/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcGraphicModule} from '@client/modules/graphic/graphic.module';
/* Local Dependencies */
import {GraphicSegmentsComponent} from './graphic-segments.component';

describe('GraphicSegmentsComponent', () => {
	let component: GraphicSegmentsComponent;
	let fixture: ComponentFixture<GraphicSegmentsComponent>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcGraphicModule],
		}).compileComponents();

		fixture = TestBed.createComponent(GraphicSegmentsComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('count', 4);
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('draws one segment per count, filling in the lit ones as they are added', () => {
		const lit = (): boolean[] =>
			Array.from<Element>(fixture.nativeElement.querySelectorAll('.graphic-segments-part')).map((part) =>
				part.classList.contains('lit'),
			);
		expect(lit()).toEqual([false, false, false, false]);

		fixture.componentRef.setInput('lit', [2, 0]);
		fixture.detectChanges();
		expect(lit()).toEqual([true, false, true, false]);
	});
});
