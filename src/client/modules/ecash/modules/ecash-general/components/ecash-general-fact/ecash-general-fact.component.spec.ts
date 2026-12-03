/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcEcashGeneralModule} from '@client/modules/ecash/modules/ecash-general/ecash-general.module';
/* Local Dependencies */
import {EcashGeneralFactComponent} from './ecash-general-fact.component';

describe('EcashGeneralFactComponent', () => {
	let component: EcashGeneralFactComponent;
	let fixture: ComponentFixture<EcashGeneralFactComponent>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcEcashGeneralModule],
		}).compileComponents();

		fixture = TestBed.createComponent(EcashGeneralFactComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('label', 'From');
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('shows its label, and a tag only when given one, in warning colours when asked', () => {
		expect(fixture.nativeElement.textContent).toContain('From');
		expect(fixture.nativeElement.querySelector('.label-state')).toBeNull();
		fixture.componentRef.setInput('tag', 'New mint');
		fixture.componentRef.setInput('warn', true);
		fixture.detectChanges();

		const tag: HTMLElement = fixture.nativeElement.querySelector('.label-state');
		expect(tag.textContent).toContain('New mint');
		expect(tag.classList).toContain('label-warning');
	});

	it('cuts a long value short unless asked to wrap it, and stacks the label above it when asked', () => {
		const value = (): HTMLElement => fixture.nativeElement.querySelector('.ecash-fact-value > span');
		expect(value().classList).toContain('text-ellipsis');

		fixture.componentRef.setInput('wrap', true);
		fixture.componentRef.setInput('stacked', true);
		fixture.detectChanges();
		expect(value().classList).not.toContain('text-ellipsis');
		expect(fixture.nativeElement.classList).toContain('ecash-fact-wrap');
		expect(fixture.nativeElement.classList).toContain('ecash-fact-stacked');
	});
});
