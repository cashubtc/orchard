/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcCashuModule} from '@client/modules/cashu/cashu.module';
/* Local Dependencies */
import {CashuNoteComponent} from './cashu-note.component';

describe('CashuNoteComponent', () => {
	let component: CashuNoteComponent;
	let fixture: ComponentFixture<CashuNoteComponent>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcCashuModule],
		}).compileComponents();

		fixture = TestBed.createComponent(CashuNoteComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('amount', 256);
		fixture.componentRef.setInput('unit', 'sat');
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});
});
