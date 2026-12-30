/* Core Dependencies */
import {NgModule} from '@angular/core';
import {CommonModule as CoreCommonModule} from '@angular/common';
/* Vendor Dependencies */
import {MatIconModule} from '@angular/material/icon';
/* Local Dependencies */
import {ServiceConfigConnectionCardComponent} from './components/service-config-connection-card/service-config-connection-card.component';

@NgModule({
	declarations: [ServiceConfigConnectionCardComponent],
	imports: [CoreCommonModule, MatIconModule],
	exports: [ServiceConfigConnectionCardComponent],
})
export class OrcServiceConfigModule {}
