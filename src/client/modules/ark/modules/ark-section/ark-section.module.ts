/* Core Dependencies */
import {NgModule} from '@angular/core';
import {CommonModule as CoreCommonModule} from '@angular/common';
import {RouterModule as CoreRouterModule} from '@angular/router';
/* Vendor Dependencies */
import {MatIconModule} from '@angular/material/icon';
import {MatSidenavModule} from '@angular/material/sidenav';
/* Application Dependencies */
import {OrcNavModule} from '@client/modules/nav/nav.module';
import {enabledGuard} from '@client/modules/routing/guards/enabled/enabled.guard';
/* Local Dependencies */
import {ArkSectionComponent} from './components/ark-section/ark-section.component';

@NgModule({
	declarations: [ArkSectionComponent],
	imports: [
		CoreRouterModule.forChild([
			{
				path: '',
				component: ArkSectionComponent,
				data: {
					section: 'ark',
				},
				children: [
					{
						path: '',
						loadChildren: () =>
							import('@client/modules/ark/modules/ark-subsection-dashboard/ark-subsection-dashboard.module').then(
								(m) => m.OrcArkSubsectionDashboardModule,
							),
						title: 'Orchard | Ark',
						canActivate: [enabledGuard],
						data: {
							section: 'ark',
							sub_section: 'dashboard',
						},
					},
				],
			},
			{
				path: 'disabled',
				loadChildren: () =>
					import('@client/modules/ark/modules/ark-subsection-disabled/ark-subsection-disabled.module').then(
						(m) => m.OrcArkSubsectionDisabledModule,
					),
				title: 'Orchard | Ark Disabled',
				data: {
					section: 'ark',
					sub_section: 'disabled',
				},
			},
		]),
		CoreCommonModule,
		MatIconModule,
		MatSidenavModule,
		OrcNavModule,
	],
})
export class OrcArkSectionModule {}
