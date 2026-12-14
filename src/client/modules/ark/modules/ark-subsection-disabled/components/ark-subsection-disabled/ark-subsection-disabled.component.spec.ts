/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
/* Native Dependencies */
import {OrcArkSubsectionDisabledModule} from '@client/modules/ark/modules/ark-subsection-disabled/ark-subsection-disabled.module';
/* Local Dependencies */
import {ArkSubsectionDisabledComponent} from './ark-subsection-disabled.component';

describe('ArkSubsectionDisabledComponent', () => {
	let component: ArkSubsectionDisabledComponent;
	let fixture: ComponentFixture<ArkSubsectionDisabledComponent>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [OrcArkSubsectionDisabledModule],
		}).compileComponents();

		fixture = TestBed.createComponent(ArkSubsectionDisabledComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('names the settings that turn the Ark section on', () => {
		const text = fixture.nativeElement.textContent;
		expect(text).toContain('ARK_TYPE');
		expect(text).toContain('ARK_API');
		expect(text).toContain('ARK_TOKEN_FILE');
	});
});
