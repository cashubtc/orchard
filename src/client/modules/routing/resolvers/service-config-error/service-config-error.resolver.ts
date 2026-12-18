/* Core Dependencies */
import {inject} from '@angular/core';
import type {ResolveFn} from '@angular/router';
/* Application Dependencies */
import {ConfigService} from '@client/modules/config/services/config.service';
import {toServiceConfigError} from '@client/modules/error/helpers/error.helpers';
import type {OrchardError} from '@client/modules/error/types/error.types';

/** The section's service config error for its disabled page, or null when its config is only absent. */
export const serviceConfigErrorResolver: ResolveFn<OrchardError | null> = (route) => {
	const section: 'bitcoin' | 'lightning' | 'mint' = route.data['section'];
	const error = inject(ConfigService).config[section]?.error;
	return error ? toServiceConfigError(error) : null;
};
