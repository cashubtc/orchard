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
		expect(component.frame()?.data).toMatch(/^UR:BYTES\/[A-Z]+$/);
		expect(fixture.nativeElement.querySelector('orc-graphic-qr')).not.toBeNull();

		fixture.componentRef.setInput('data', 'cashuB'.padEnd(400, 'x'));
		fixture.detectChanges();
		expect(component.frame()?.data).toMatch(/^UR:BYTES\/1-3\/[A-Z]+$/);
		tick(150);
		expect(component.frame()?.data).toMatch(/^UR:BYTES\/2-3\//);
		fixture.destroy();
	}));

	it('holds its frame while paused, and plays on once it no longer is', fakeAsync(() => {
		fixture.componentRef.setInput('data', 'cashuB'.padEnd(400, 'x'));
		fixture.detectChanges();
		fixture.componentRef.setInput('paused', true);
		fixture.detectChanges();
		const held = component.frame()?.data;
		tick(450);
		expect(component.frame()?.data).toBe(held);

		fixture.componentRef.setInput('paused', false);
		fixture.detectChanges();
		expect(component.frame()?.data).not.toBe(held);
		fixture.destroy();
	}));

	it('marks which part shows in a bar inside the tile, only when there is more than one', fakeAsync(() => {
		const current = (): number =>
			Array.from<Element>(fixture.nativeElement.querySelectorAll('.graphic-qr-animated-part')).findIndex((part) =>
				part.classList.contains('current'),
			);
		expect(fixture.nativeElement.querySelector('.graphic-qr-animated-parts')).toBeNull();

		fixture.componentRef.setInput('data', 'cashuB'.padEnd(400, 'x'));
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelectorAll('orc-graphic-qr .graphic-qr-animated-part').length).toBe(3);
		expect(current()).toBe(0);
		tick(150);
		fixture.detectChanges();
		expect(current()).toBe(1);
		fixture.destroy();
	}));
});
