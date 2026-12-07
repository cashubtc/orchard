/* Core Dependencies */
import {NgModule} from '@angular/core';
import {CommonModule} from '@angular/common';
import {ReactiveFormsModule} from '@angular/forms';
/* Vendor Dependencies */
import {MatIconModule} from '@angular/material/icon';
import {MatCardModule} from '@angular/material/card';
import {MatRippleModule} from '@angular/material/core';
import {MatButtonModule} from '@angular/material/button';
import {MatButtonToggleModule} from '@angular/material/button-toggle';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatInputModule} from '@angular/material/input';
import {MatProgressSpinnerModule} from '@angular/material/progress-spinner';
import {MatCheckboxModule} from '@angular/material/checkbox';
/* Application Dependencies */
import {OrcLocalModule} from '@client/modules/local/local.module';
import {OrcDataModule} from '@client/modules/data/data.module';
import {OrcGraphicModule} from '@client/modules/graphic/graphic.module';
import {OrcFormModule} from '@client/modules/form/form.module';
import {OrcNetworkModule} from '@client/modules/network/network.module';
import {OrcButtonModule} from '@client/modules/button/button.module';
import {OrcCashuModule} from '@client/modules/cashu/cashu.module';
import {OrcAuthGeneralModule} from '@client/modules/auth/modules/auth-general/auth-general.module';
import {OrcScanModule} from '@client/modules/scan/scan.module';
/* Local Dependencies */
import {EcashGeneralNoteComponent} from './components/ecash-general-note/ecash-general-note.component';
import {EcashGeneralBalanceComponent} from './components/ecash-general-balance/ecash-general-balance.component';
import {EcashGeneralMintsComponent} from './components/ecash-general-mints/ecash-general-mints.component';
import {EcashGeneralMintIconComponent} from './components/ecash-general-mint-icon/ecash-general-mint-icon.component';
import {EcashGeneralActionsComponent} from './components/ecash-general-actions/ecash-general-actions.component';
import {EcashGeneralIssueComponent} from './components/ecash-general-issue/ecash-general-issue.component';
import {EcashGeneralSolvencyComponent} from './components/ecash-general-solvency/ecash-general-solvency.component';
import {EcashGeneralMintComponent} from './components/ecash-general-mint/ecash-general-mint.component';
import {EcashGeneralAmountHeroComponent} from './components/ecash-general-amount-hero/ecash-general-amount-hero.component';
import {EcashGeneralMintChipComponent} from './components/ecash-general-mint-chip/ecash-general-mint-chip.component';
import {EcashGeneralUnitPickerComponent} from './components/ecash-general-unit-picker/ecash-general-unit-picker.component';
import {EcashGeneralBalanceAmountComponent} from './components/ecash-general-balance-amount/ecash-general-balance-amount.component';
import {EcashGeneralActivityComponent} from './components/ecash-general-activity/ecash-general-activity.component';
import {EcashGeneralMintInfoComponent} from './components/ecash-general-mint-info/ecash-general-mint-info.component';
import {EcashGeneralMintAddComponent} from './components/ecash-general-mint-add/ecash-general-mint-add.component';
import {EcashGeneralMintViewComponent} from './components/ecash-general-mint-view/ecash-general-mint-view.component';
import {EcashGeneralMintHeaderComponent} from './components/ecash-general-mint-header/ecash-general-mint-header.component';
import {EcashGeneralMintDetailsComponent} from './components/ecash-general-mint-details/ecash-general-mint-details.component';
import {EcashGeneralBackupComponent} from './components/ecash-general-backup/ecash-general-backup.component';
import {EcashGeneralRestoreUrlsComponent} from './components/ecash-general-restore-urls/ecash-general-restore-urls.component';
import {EcashGeneralSendReceiveComponent} from './components/ecash-general-send-receive/ecash-general-send-receive.component';
import {EcashGeneralReceiveTokenComponent} from './components/ecash-general-receive-token/ecash-general-receive-token.component';
import {EcashGeneralMethodChipComponent} from './components/ecash-general-method-chip/ecash-general-method-chip.component';
import {EcashGeneralFactComponent} from './components/ecash-general-fact/ecash-general-fact.component';
import {EcashGeneralPaymentInputComponent} from './components/ecash-general-payment-input/ecash-general-payment-input.component';
import {EcashGeneralAmountComponent} from './components/ecash-general-amount/ecash-general-amount.component';
import {EcashGeneralMintPickerComponent} from './components/ecash-general-mint-picker/ecash-general-mint-picker.component';
import {EcashGeneralSendTokenComponent} from './components/ecash-general-send-token/ecash-general-send-token.component';
import {EcashGeneralSentTokenComponent} from './components/ecash-general-sent-token/ecash-general-sent-token.component';
import {EcashGeneralMemoToggleComponent} from './components/ecash-general-memo-toggle/ecash-general-memo-toggle.component';
import {EcashGeneralMemoFieldComponent} from './components/ecash-general-memo-field/ecash-general-memo-field.component';
import {EcashGeneralReceivedComponent} from './components/ecash-general-received/ecash-general-received.component';
import {EcashGeneralMintQuoteNewComponent} from './components/ecash-general-mint-quote-new/ecash-general-mint-quote-new.component';
import {EcashGeneralMintQuoteComponent} from './components/ecash-general-mint-quote/ecash-general-mint-quote.component';
import {EcashGeneralMintQuoteLatestComponent} from './components/ecash-general-mint-quote-latest/ecash-general-mint-quote-latest.component';
import {EcashGeneralOfferNewComponent} from './components/ecash-general-offer-new/ecash-general-offer-new.component';
import {EcashGeneralPayToComponent} from './components/ecash-general-pay-to/ecash-general-pay-to.component';
import {EcashGeneralPayReviewComponent} from './components/ecash-general-pay-review/ecash-general-pay-review.component';
import {EcashGeneralMaxButtonComponent} from './components/ecash-general-max-button/ecash-general-max-button.component';
import {EcashGeneralScanComponent} from './components/ecash-general-scan/ecash-general-scan.component';

@NgModule({
	declarations: [
		EcashGeneralNoteComponent,
		EcashGeneralBalanceComponent,
		EcashGeneralMintsComponent,
		EcashGeneralMintIconComponent,
		EcashGeneralActionsComponent,
		EcashGeneralIssueComponent,
		EcashGeneralSolvencyComponent,
		EcashGeneralMintComponent,
		EcashGeneralAmountHeroComponent,
		EcashGeneralMintChipComponent,
		EcashGeneralUnitPickerComponent,
		EcashGeneralBalanceAmountComponent,
		EcashGeneralActivityComponent,
		EcashGeneralMintInfoComponent,
		EcashGeneralMintAddComponent,
		EcashGeneralMintViewComponent,
		EcashGeneralMintHeaderComponent,
		EcashGeneralMintDetailsComponent,
		EcashGeneralBackupComponent,
		EcashGeneralRestoreUrlsComponent,
		EcashGeneralSendReceiveComponent,
		EcashGeneralReceiveTokenComponent,
		EcashGeneralMethodChipComponent,
		EcashGeneralFactComponent,
		EcashGeneralPaymentInputComponent,
		EcashGeneralAmountComponent,
		EcashGeneralMintPickerComponent,
		EcashGeneralSendTokenComponent,
		EcashGeneralSentTokenComponent,
		EcashGeneralMemoToggleComponent,
		EcashGeneralMemoFieldComponent,
		EcashGeneralReceivedComponent,
		EcashGeneralMintQuoteNewComponent,
		EcashGeneralMintQuoteComponent,
		EcashGeneralMintQuoteLatestComponent,
		EcashGeneralOfferNewComponent,
		EcashGeneralPayToComponent,
		EcashGeneralPayReviewComponent,
		EcashGeneralMaxButtonComponent,
		EcashGeneralScanComponent,
	],
	imports: [
		CommonModule,
		ReactiveFormsModule,
		MatIconModule,
		MatCardModule,
		MatRippleModule,
		MatButtonModule,
		MatButtonToggleModule,
		MatFormFieldModule,
		MatInputModule,
		MatProgressSpinnerModule,
		MatCheckboxModule,
		OrcLocalModule,
		OrcDataModule,
		OrcGraphicModule,
		OrcFormModule,
		OrcNetworkModule,
		OrcButtonModule,
		OrcCashuModule,
		OrcAuthGeneralModule,
		OrcScanModule,
	],
	exports: [
		EcashGeneralNoteComponent,
		EcashGeneralBalanceComponent,
		EcashGeneralMintsComponent,
		EcashGeneralActionsComponent,
		EcashGeneralActivityComponent,
		EcashGeneralRestoreUrlsComponent,
	],
})
export class OrcEcashGeneralModule {}
