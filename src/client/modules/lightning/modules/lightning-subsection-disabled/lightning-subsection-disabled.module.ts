/* Core Dependencies */
import {NgModule} from '@angular/core';
import {RouterModule as CoreRouterModule} from '@angular/router';
/* Vendor Dependencies */
import {MatIconModule} from '@angular/material/icon';

/* Application Dependencies */
import {OrcPublicModule} from '@client/modules/public/public.module';
import {OrcErrorModule} from '@client/modules/error/error.module';
import {serviceConfigErrorResolver} from '@client/modules/routing/resolvers/service-config-error/service-config-error.resolver';
/* Local Dependencies */
import {LightningSubsectionDisabledComponent} from './components/lightning-subsection-disabled/lightning-subsection-disabled.component';

@NgModule({
	declarations: [LightningSubsectionDisabledComponent],
	imports: [
		CoreRouterModule.forChild([
			{
				path: '',
				component: LightningSubsectionDisabledComponent,
				resolve: {service_error: serviceConfigErrorResolver},
			},
		]),
		MatIconModule,
		OrcPublicModule,
		OrcErrorModule,
	],
	exports: [],
})
export class OrcLightningSubsectionDisabledModule {}
