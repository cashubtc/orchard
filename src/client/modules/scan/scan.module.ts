/* Core Dependencies */
import {NgModule} from '@angular/core';
import {CommonModule} from '@angular/common';
/* Vendor Dependencies */
import {MatIconModule} from '@angular/material/icon';
import {MatButtonModule} from '@angular/material/button';
/* Application Dependencies */
import {OrcGraphicModule} from '@client/modules/graphic/graphic.module';
/* Local Dependencies */
import {ScanViewComponent} from './components/scan-view/scan-view.component';

@NgModule({
	declarations: [ScanViewComponent],
	imports: [CommonModule, MatIconModule, MatButtonModule, OrcGraphicModule],
	exports: [ScanViewComponent],
})
export class OrcScanModule {}
