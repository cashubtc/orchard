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
import {MatButtonToggleModule} from '@angular/material/button-toggle';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatInputModule} from '@angular/material/input';
import {MatProgressSpinnerModule} from '@angular/material/progress-spinner';
/* Application Dependencies */
import {OrcLocalModule} from '@client/modules/local/local.module';
import {OrcDataModule} from '@client/modules/data/data.module';
import {OrcGraphicModule} from '@client/modules/graphic/graphic.module';
import {OrcFormModule} from '@client/modules/form/form.module';
import {OrcNetworkModule} from '@client/modules/network/network.module';
import {OrcButtonModule} from '@client/modules/button/button.module';
import {OrcCashuModule} from '@client/modules/cashu/cashu.module';
import {OrcScanModule} from '@client/modules/scan/scan.module';
/* Native Dependencies */
import {OrcEcashGeneralModule} from '@client/modules/ecash/modules/ecash-general/ecash-general.module';
/* Local Dependencies */
import {EcashSubsectionWalletComponent} from './components/ecash-subsection-wallet/ecash-subsection-wallet.component';
import {EcashSubsectionWalletMintsComponent} from './components/ecash-subsection-wallet-mints/ecash-subsection-wallet-mints.component';
import {EcashSubsectionWalletMintComponent} from './components/ecash-subsection-wallet-mint/ecash-subsection-wallet-mint.component';
import {EcashSubsectionWalletMintHeaderComponent} from './components/ecash-subsection-wallet-mint-header/ecash-subsection-wallet-mint-header.component';
import {EcashSubsectionWalletMintIconComponent} from './components/ecash-subsection-wallet-mint-icon/ecash-subsection-wallet-mint-icon.component';
import {EcashSubsectionWalletSolvencyComponent} from './components/ecash-subsection-wallet-solvency/ecash-subsection-wallet-solvency.component';
import {EcashSubsectionWalletActivityComponent} from './components/ecash-subsection-wallet-activity/ecash-subsection-wallet-activity.component';
import {EcashSubsectionWalletMintAddComponent} from './components/ecash-subsection-wallet-mint-add/ecash-subsection-wallet-mint-add.component';
import {EcashSubsectionWalletMintViewComponent} from './components/ecash-subsection-wallet-mint-view/ecash-subsection-wallet-mint-view.component';
import {EcashSubsectionWalletMintInfoComponent} from './components/ecash-subsection-wallet-mint-info/ecash-subsection-wallet-mint-info.component';
import {EcashSubsectionWalletMintDetailsComponent} from './components/ecash-subsection-wallet-mint-details/ecash-subsection-wallet-mint-details.component';
import {EcashSubsectionWalletIssueComponent} from './components/ecash-subsection-wallet-issue/ecash-subsection-wallet-issue.component';
import {EcashSubsectionWalletSendReceiveComponent} from './components/ecash-subsection-wallet-send-receive/ecash-subsection-wallet-send-receive.component';
import {EcashSubsectionWalletReceiveTokenComponent} from './components/ecash-subsection-wallet-receive-token/ecash-subsection-wallet-receive-token.component';
import {EcashSubsectionWalletSendTokenComponent} from './components/ecash-subsection-wallet-send-token/ecash-subsection-wallet-send-token.component';
import {EcashSubsectionWalletSentTokenComponent} from './components/ecash-subsection-wallet-sent-token/ecash-subsection-wallet-sent-token.component';
import {EcashSubsectionWalletReceivedComponent} from './components/ecash-subsection-wallet-received/ecash-subsection-wallet-received.component';
import {EcashSubsectionWalletMintQuoteComponent} from './components/ecash-subsection-wallet-mint-quote/ecash-subsection-wallet-mint-quote.component';
import {EcashSubsectionWalletMintQuoteNewComponent} from './components/ecash-subsection-wallet-mint-quote-new/ecash-subsection-wallet-mint-quote-new.component';
import {EcashSubsectionWalletMintQuoteLatestComponent} from './components/ecash-subsection-wallet-mint-quote-latest/ecash-subsection-wallet-mint-quote-latest.component';
import {EcashSubsectionWalletOfferNewComponent} from './components/ecash-subsection-wallet-offer-new/ecash-subsection-wallet-offer-new.component';
import {EcashSubsectionWalletPayToComponent} from './components/ecash-subsection-wallet-pay-to/ecash-subsection-wallet-pay-to.component';
import {EcashSubsectionWalletPayReviewComponent} from './components/ecash-subsection-wallet-pay-review/ecash-subsection-wallet-pay-review.component';
import {EcashSubsectionWalletPaymentInputComponent} from './components/ecash-subsection-wallet-payment-input/ecash-subsection-wallet-payment-input.component';
import {EcashSubsectionWalletMaxButtonComponent} from './components/ecash-subsection-wallet-max-button/ecash-subsection-wallet-max-button.component';
import {EcashSubsectionWalletScanComponent} from './components/ecash-subsection-wallet-scan/ecash-subsection-wallet-scan.component';
import {EcashSubsectionWalletAmountComponent} from './components/ecash-subsection-wallet-amount/ecash-subsection-wallet-amount.component';
import {EcashSubsectionWalletAmountHeroComponent} from './components/ecash-subsection-wallet-amount-hero/ecash-subsection-wallet-amount-hero.component';
import {EcashSubsectionWalletMemoToggleComponent} from './components/ecash-subsection-wallet-memo-toggle/ecash-subsection-wallet-memo-toggle.component';
import {EcashSubsectionWalletMemoFieldComponent} from './components/ecash-subsection-wallet-memo-field/ecash-subsection-wallet-memo-field.component';
import {EcashSubsectionWalletMintChipComponent} from './components/ecash-subsection-wallet-mint-chip/ecash-subsection-wallet-mint-chip.component';
import {EcashSubsectionWalletMintPickerComponent} from './components/ecash-subsection-wallet-mint-picker/ecash-subsection-wallet-mint-picker.component';
import {EcashSubsectionWalletUnitPickerComponent} from './components/ecash-subsection-wallet-unit-picker/ecash-subsection-wallet-unit-picker.component';
import {EcashSubsectionWalletMethodChipComponent} from './components/ecash-subsection-wallet-method-chip/ecash-subsection-wallet-method-chip.component';
import {EcashSubsectionWalletFactComponent} from './components/ecash-subsection-wallet-fact/ecash-subsection-wallet-fact.component';

@NgModule({
	declarations: [
		EcashSubsectionWalletComponent,
		EcashSubsectionWalletMintsComponent,
		EcashSubsectionWalletMintComponent,
		EcashSubsectionWalletMintHeaderComponent,
		EcashSubsectionWalletMintIconComponent,
		EcashSubsectionWalletSolvencyComponent,
		EcashSubsectionWalletActivityComponent,
		EcashSubsectionWalletMintAddComponent,
		EcashSubsectionWalletMintViewComponent,
		EcashSubsectionWalletMintInfoComponent,
		EcashSubsectionWalletMintDetailsComponent,
		EcashSubsectionWalletIssueComponent,
		EcashSubsectionWalletSendReceiveComponent,
		EcashSubsectionWalletReceiveTokenComponent,
		EcashSubsectionWalletSendTokenComponent,
		EcashSubsectionWalletSentTokenComponent,
		EcashSubsectionWalletReceivedComponent,
		EcashSubsectionWalletMintQuoteComponent,
		EcashSubsectionWalletMintQuoteNewComponent,
		EcashSubsectionWalletMintQuoteLatestComponent,
		EcashSubsectionWalletOfferNewComponent,
		EcashSubsectionWalletPayToComponent,
		EcashSubsectionWalletPayReviewComponent,
		EcashSubsectionWalletPaymentInputComponent,
		EcashSubsectionWalletMaxButtonComponent,
		EcashSubsectionWalletScanComponent,
		EcashSubsectionWalletAmountComponent,
		EcashSubsectionWalletAmountHeroComponent,
		EcashSubsectionWalletMemoToggleComponent,
		EcashSubsectionWalletMemoFieldComponent,
		EcashSubsectionWalletMintChipComponent,
		EcashSubsectionWalletMintPickerComponent,
		EcashSubsectionWalletUnitPickerComponent,
		EcashSubsectionWalletMethodChipComponent,
		EcashSubsectionWalletFactComponent,
	],
	imports: [
		CommonModule,
		ReactiveFormsModule,
		CoreRouterModule.forChild([
			{
				path: '',
				component: EcashSubsectionWalletComponent,
			},
		]),
		MatIconModule,
		MatCardModule,
		MatRippleModule,
		MatButtonModule,
		MatButtonToggleModule,
		MatFormFieldModule,
		MatInputModule,
		MatProgressSpinnerModule,
		OrcLocalModule,
		OrcDataModule,
		OrcGraphicModule,
		OrcFormModule,
		OrcNetworkModule,
		OrcButtonModule,
		OrcCashuModule,
		OrcScanModule,
		OrcEcashGeneralModule,
	],
	exports: [],
})
export class OrcEcashSubsectionWalletModule {}
