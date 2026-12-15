/* Core Dependencies */
import {NgModule} from '@angular/core';
import {CommonModule} from '@angular/common';
/* Vendor Dependencies */
import {MatIconModule} from '@angular/material/icon';
import {MatDialogModule} from '@angular/material/dialog';
import {MatButtonModule} from '@angular/material/button';
import {MatSliderModule} from '@angular/material/slider';
/* Native Module Dependencies */
import {GraphicOrchardLogoComponent} from './components/graphic-orchard-logo/graphic-orchard-logo.component';
import {GraphicAssetComponent} from './components/graphic-asset/graphic-asset.component';
import {GraphicOracleComponent} from './components/graphic-oracle/graphic-oracle.component';
import {GraphicOracleIconComponent} from './components/graphic-oracle-icon/graphic-oracle-icon.component';
import {GraphicStatusComponent} from './components/graphic-status/graphic-status.component';
import {GraphicGroundskeeperComponent} from './components/graphic-groundskeeper/graphic-groundskeeper.component';
import {GraphicQrComponent} from './components/graphic-qr/graphic-qr.component';
import {GraphicQrDialogComponent} from './components/graphic-qr-dialog/graphic-qr-dialog.component';
import {GraphicQrAnimatedComponent} from './components/graphic-qr-animated/graphic-qr-animated.component';
import {GraphicCoinStackComponent} from './components/graphic-coin-stack/graphic-coin-stack.component';
import {GraphicAddressComponent} from './components/graphic-address/graphic-address.component';
import {GraphicSegmentsComponent} from './components/graphic-segments/graphic-segments.component';

@NgModule({
	declarations: [
		GraphicOrchardLogoComponent,
		GraphicAssetComponent,
		GraphicOracleComponent,
		GraphicOracleIconComponent,
		GraphicStatusComponent,
		GraphicGroundskeeperComponent,
		GraphicQrComponent,
		GraphicQrDialogComponent,
		GraphicQrAnimatedComponent,
		GraphicCoinStackComponent,
		GraphicAddressComponent,
		GraphicSegmentsComponent,
	],
	imports: [CommonModule, MatIconModule, MatDialogModule, MatButtonModule, MatSliderModule],
	exports: [
		GraphicOrchardLogoComponent,
		GraphicAssetComponent,
		GraphicOracleComponent,
		GraphicOracleIconComponent,
		GraphicStatusComponent,
		GraphicGroundskeeperComponent,
		GraphicQrComponent,
		GraphicQrAnimatedComponent,
		GraphicCoinStackComponent,
		GraphicAddressComponent,
		GraphicSegmentsComponent,
	],
})
export class OrcGraphicModule {}
