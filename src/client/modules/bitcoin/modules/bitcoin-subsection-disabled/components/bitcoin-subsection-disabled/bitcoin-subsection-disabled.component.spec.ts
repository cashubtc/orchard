/* Core Dependencies */
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {ActivatedRoute} from '@angular/router';
/* Application Dependencies */
import {toServiceConfigError} from '@client/modules/error/helpers/error.helpers';
import type {OrchardError} from '@client/modules/error/types/error.types';
/* Native Dependencies */
import {OrcBitcoinSubsectionDisabledModule} from '@client/modules/bitcoin/modules/bitcoin-subsection-disabled/bitcoin-subsection-disabled.module';
/* Local Dependencies */
import {BitcoinSubsectionDisabledComponent} from './bitcoin-subsection-disabled.component';

describe('BitcoinSubsectionDisabledComponent', () => {
	let component: BitcoinSubsectionDisabledComponent;
	let fixture: ComponentFixture<BitcoinSubsectionDisabledComponent>;

	/** Render the page with what the disabled route resolved. */
	async function setup(service_error: OrchardError | null): Promise<void> {
		await TestBed.configureTestingModule({
			imports: [OrcBitcoinSubsectionDisabledModule],
			providers: [{provide: ActivatedRoute, useValue: {snapshot: {data: {service_error}}}}],
		}).compileComponents();

		fixture = TestBed.createComponent(BitcoinSubsectionDisabledComponent);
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
		await setup(toServiceConfigError('Invalid BITCOIN_TYPE: knots'));
		expect(fixture.nativeElement.querySelector('orc-public-docs-link-card')).toBeNull();
		expect(fixture.nativeElement.querySelector('orc-error-resolve').textContent).toContain('Invalid BITCOIN_TYPE: knots');
	});
});
