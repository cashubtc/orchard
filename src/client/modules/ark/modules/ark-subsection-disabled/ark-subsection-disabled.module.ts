/* Core Dependencies */
import {NgModule} from '@angular/core';
import {RouterModule as CoreRouterModule} from '@angular/router';
/* Vendor Dependencies */
import {MatIconModule} from '@angular/material/icon';
/* Application Dependencies */
import {OrcPublicModule} from '@client/modules/public/public.module';
/* Local Dependencies */
import {ArkSubsectionDisabledComponent} from './components/ark-subsection-disabled/ark-subsection-disabled.component';

@NgModule({
	declarations: [ArkSubsectionDisabledComponent],
	imports: [
		CoreRouterModule.forChild([
			{
				path: '',
				component: ArkSubsectionDisabledComponent,
			},
		]),
		MatIconModule,
		OrcPublicModule,
	],
})
export class OrcArkSubsectionDisabledModule {}
