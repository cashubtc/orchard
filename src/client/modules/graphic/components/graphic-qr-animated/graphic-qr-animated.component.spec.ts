/* Core Dependencies */
import {ComponentFixture, TestBed, fakeAsync, tick} from '@angular/core/testing';
/* Native Dependencies */
import {OrcGraphicModule} from '@client/modules/graphic/graphic.module';
/* Local Dependencies */
import {GraphicQrAnimatedComponent} from './graphic-qr-animated.component';

describe('GraphicQrAnimatedComponent', () => {
	let component: GraphicQrAnimatedComponent;
	let fixture: ComponentFixture<GraphicQrAnimatedComponent>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcGraphicModule],
		}).compileComponents();

		fixture = TestBed.createComponent(GraphicQrAnimatedComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('data', 'cashuBshort');
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('shows short text as one UR frame, and longer text as UR parts that change every 150 ms', fakeAsync(() => {
		expect(component.frame()).toMatch(/^UR:BYTES\/[A-Z]+$/);
		expect(fixture.nativeElement.querySelector('orc-graphic-qr')).not.toBeNull();

		fixture.componentRef.setInput('data', 'cashuB'.padEnd(400, 'x'));
		fixture.detectChanges();
		expect(component.frame()).toMatch(/^UR:BYTES\/1-3\/[A-Z]+$/);
		tick(150);
		expect(component.frame()).toMatch(/^UR:BYTES\/2-3\//);
		fixture.destroy();
	}));
});
