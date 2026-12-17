/* Core Dependencies */
import {inject} from '@angular/core';
import type {CanMatchFn} from '@angular/router';
/* Application Dependencies */
import {ConfigService} from '@client/modules/config/services/config.service';

/** Matches only while the service status load has failed */
export const statusErrorGuard: CanMatchFn = () => inject(ConfigService).status_error() !== null;
