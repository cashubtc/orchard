/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {ActivatedRoute} from '@angular/router';
/* Application Dependencies */
import {toServiceConfigError} from '@client/modules/error/helpers/error.helpers';
import type {OrchardError} from '@client/modules/error/types/error.types';
/* Native Dependencies */
import {OrcLightningSubsectionDisabledModule} from '@client/modules/lightning/modules/lightning-subsection-disabled/lightning-subsection-disabled.module';
/* Local Dependencies */
import {LightningSubsectionDisabledComponent} from './lightning-subsection-disabled.component';

describe('LightningSubsectionDisabledComponent', () => {
	let component: LightningSubsectionDisabledComponent;
	let fixture: ComponentFixture<LightningSubsectionDisabledComponent>;

	/** Render the page with what the disabled route resolved. */
	async function setup(service_error: OrchardError | null): Promise<void> {
		await TestBed.configureTestingModule({
			imports: [OrcLightningSubsectionDisabledModule],
			providers: [{provide: ActivatedRoute, useValue: {snapshot: {data: {service_error}}}}],
		}).compileComponents();

		fixture = TestBed.createComponent(LightningSubsectionDisabledComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	}

	it('should show the docs card when there is no config error', async () => {
		await setup(null);
		expect(component).toBeTruthy();
		expect(fixture.nativeElement.querySelector('orc-public-docs-link-card')).not.toBeNull();
		expect(fixture.nativeElement.querySelector('orc-error-resolve')).toBeNull();
	});

	it('should show the config error in place of the docs card', async () => {
		await setup(toServiceConfigError('Invalid LIGHTNING_TYPE: eclair'));
		expect(fixture.nativeElement.querySelector('orc-public-docs-link-card')).toBeNull();
		expect(fixture.nativeElement.querySelector('orc-error-resolve').textContent).toContain('Invalid LIGHTNING_TYPE: eclair');
	});
});
