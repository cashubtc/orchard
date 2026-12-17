/* Core Dependencies */
import {Module} from '@nestjs/common';
import {TypeOrmModule} from '@nestjs/typeorm';
/* Application Dependencies */
import {PrometheusModule} from '#server/modules/prometheus/prometheus.module';
import {SettingModule} from '#server/modules/setting/setting.module';
import {ServiceLifecycleModule} from '#server/modules/service-lifecycle/service-lifecycle.module';
/* Local Dependencies */
import {MintMetrics} from './mintmetrics.entity.js';
import {MintMetricsService} from './mintmetrics.service.js';

@Module({
	imports: [TypeOrmModule.forFeature([MintMetrics]), PrometheusModule, SettingModule, ServiceLifecycleModule],
	providers: [MintMetricsService],
	exports: [MintMetricsService],
})
export class MintMetricsModule {}
