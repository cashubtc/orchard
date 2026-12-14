/* Core Dependencies */
import {NgModule} from '@angular/core';
import {CommonModule} from '@angular/common';
import {ReactiveFormsModule} from '@angular/forms';
import {RouterModule as CoreRouterModule} from '@angular/router';
/* Vendor Dependencies */
import {MatIconModule} from '@angular/material/icon';
import {MatCardModule} from '@angular/material/card';
import {MatRippleModule} from '@angular/material/core';
import {MatButtonModule} from '@angular/material/button';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatInputModule} from '@angular/material/input';
import {MatTableModule} from '@angular/material/table';
import {MatSlideToggleModule} from '@angular/material/slide-toggle';
import {MatProgressSpinnerModule} from '@angular/material/progress-spinner';
/* Application Dependencies */
import {OrcLocalModule} from '@client/modules/local/local.module';
import {OrcDataModule} from '@client/modules/data/data.module';
import {OrcGraphicModule} from '@client/modules/graphic/graphic.module';
import {OrcFormModule} from '@client/modules/form/form.module';
import {OrcErrorModule} from '@client/modules/error/error.module';
/* Local Dependencies */
import {ArkSubsectionDashboardComponent} from './components/ark-subsection-dashboard/ark-subsection-dashboard.component';
import {ArkSubsectionDashboardBalanceComponent} from './components/ark-subsection-dashboard-balance/ark-subsection-dashboard-balance.component';
import {ArkSubsectionDashboardInfoComponent} from './components/ark-subsection-dashboard-info/ark-subsection-dashboard-info.component';
import {ArkSubsectionDashboardActionsComponent} from './components/ark-subsection-dashboard-actions/ark-subsection-dashboard-actions.component';
import {ArkSubsectionDashboardMovementsComponent} from './components/ark-subsection-dashboard-movements/ark-subsection-dashboard-movements.component';
import {ArkSubsectionDashboardVtxosComponent} from './components/ark-subsection-dashboard-vtxos/ark-subsection-dashboard-vtxos.component';
import {ArkSubsectionDashboardActionComponent} from './components/ark-subsection-dashboard-action/ark-subsection-dashboard-action.component';

@NgModule({
	declarations: [
		ArkSubsectionDashboardComponent,
		ArkSubsectionDashboardBalanceComponent,
		ArkSubsectionDashboardInfoComponent,
		ArkSubsectionDashboardActionsComponent,
		ArkSubsectionDashboardMovementsComponent,
		ArkSubsectionDashboardVtxosComponent,
		ArkSubsectionDashboardActionComponent,
	],
	imports: [
		CoreRouterModule.forChild([
			{
				path: '',
				component: ArkSubsectionDashboardComponent,
			},
		]),
		CommonModule,
		ReactiveFormsModule,
		MatIconModule,
		MatCardModule,
		MatRippleModule,
		MatButtonModule,
		MatFormFieldModule,
		MatInputModule,
		MatTableModule,
		MatSlideToggleModule,
		MatProgressSpinnerModule,
		OrcLocalModule,
		OrcDataModule,
		OrcGraphicModule,
		OrcFormModule,
		OrcErrorModule,
	],
})
export class OrcArkSubsectionDashboardModule {}
