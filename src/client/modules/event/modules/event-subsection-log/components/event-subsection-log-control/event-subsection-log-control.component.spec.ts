/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcEventSubsectionLogModule} from '@client/modules/event/modules/event-subsection-log/event-subsection-log.module';
/* Local Dependencies */
import {EventSubsectionLogControlComponent} from './event-subsection-log-control.component';

describe('EventSubsectionLogControlComponent', () => {
	let component: EventSubsectionLogControlComponent;
	let fixture: ComponentFixture<EventSubsectionLogControlComponent>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcEventSubsectionLogModule],
		}).compileComponents();

		fixture = TestBed.createComponent(EventSubsectionLogControlComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('device_type', 'desktop');
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});
});
