/* Core Dependencies */
import {NgModule} from '@angular/core';
import {ReactiveFormsModule} from '@angular/forms';
/* Vendor Dependencies */
import {MatIconModule} from '@angular/material/icon';
import {MatCardModule} from '@angular/material/card';
import {MatRippleModule} from '@angular/material/core';
import {MatButtonModule} from '@angular/material/button';
import {MatCheckboxModule} from '@angular/material/checkbox';
/* Application Dependencies */
import {OrcLocalModule} from '@client/modules/local/local.module';
import {OrcGraphicModule} from '@client/modules/graphic/graphic.module';
import {OrcFormModule} from '@client/modules/form/form.module';
import {OrcButtonModule} from '@client/modules/button/button.module';
import {OrcCashuModule} from '@client/modules/cashu/cashu.module';
import {OrcAuthGeneralModule} from '@client/modules/auth/modules/auth-general/auth-general.module';
/* Local Dependencies */
import {EcashGeneralBalanceComponent} from './components/ecash-general-balance/ecash-general-balance.component';
import {EcashGeneralBalanceAmountComponent} from './components/ecash-general-balance-amount/ecash-general-balance-amount.component';
import {EcashGeneralActionsComponent} from './components/ecash-general-actions/ecash-general-actions.component';
import {EcashGeneralBackupComponent} from './components/ecash-general-backup/ecash-general-backup.component';
import {EcashGeneralRestoreUrlsComponent} from './components/ecash-general-restore-urls/ecash-general-restore-urls.component';

@NgModule({
	declarations: [
		EcashGeneralBalanceComponent,
		EcashGeneralBalanceAmountComponent,
		EcashGeneralActionsComponent,
		EcashGeneralBackupComponent,
		EcashGeneralRestoreUrlsComponent,
	],
	imports: [
		ReactiveFormsModule,
		MatIconModule,
		MatCardModule,
		MatRippleModule,
		MatButtonModule,
		MatCheckboxModule,
		OrcLocalModule,
		OrcGraphicModule,
		OrcFormModule,
		OrcButtonModule,
		OrcCashuModule,
		OrcAuthGeneralModule,
	],
	exports: [EcashGeneralBalanceComponent, EcashGeneralActionsComponent, EcashGeneralRestoreUrlsComponent],
})
export class OrcEcashGeneralModule {}
