/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcFormModule} from '@client/modules/form/form.module';
/* Local Dependencies */
import {FormPanelEmptyComponent} from './form-panel-empty.component';

describe('FormPanelEmptyComponent', () => {
	let component: FormPanelEmptyComponent;
	let fixture: ComponentFixture<FormPanelEmptyComponent>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcFormModule],
		}).compileComponents();

		fixture = TestBed.createComponent(FormPanelEmptyComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('icon', 'account_balance_wallet');
		fixture.componentRef.setInput('heading', 'Nothing to send yet');
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('shows its icon and heading', () => {
		expect(fixture.nativeElement.querySelector('mat-icon').textContent).toContain('account_balance_wallet');
		expect(fixture.nativeElement.querySelector('h2').textContent).toContain('Nothing to send yet');
	});
});
