/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcNavModule} from '@client/modules/nav/nav.module';
/* Local Dependencies */
import {NavPrimaryItemsComponent} from './nav-primary-items.component';

describe('NavPrimaryItemsComponent', () => {
	let component: NavPrimaryItemsComponent;
	let fixture: ComponentFixture<NavPrimaryItemsComponent>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcNavModule],
		}).compileComponents();

		fixture = TestBed.createComponent(NavPrimaryItemsComponent);
		component = fixture.componentInstance;
		fixture.componentRef.setInput('active_section', '');
		fixture.componentRef.setInput('enabled_bitcoin', false);
		fixture.componentRef.setInput('enabled_lightning', false);
		fixture.componentRef.setInput('enabled_mint', false);
		fixture.componentRef.setInput('online_bitcoin', false);
		fixture.componentRef.setInput('online_lightning', false);
		fixture.componentRef.setInput('online_mint', false);
		fixture.componentRef.setInput('syncing_bitcoin', false);
		fixture.componentRef.setInput('syncing_lightning', false);
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});
});
