/* Core Dependencies */
import {Injectable, Logger} from '@nestjs/common';
/* Local Dependencies */
import {OrchardErrorCode} from './error.types.js';

@Injectable()
export class ErrorService {
	constructor() {}

	public resolveError(
		logger: Logger,
		error: any,
		tag: string,
		{errord}: {errord: OrchardErrorCode},
	): {code: OrchardErrorCode; details?: string} {
		// logger.error(tag);
		// logger.debug(`${tag}: ${error}`);
		const normalized = this.normalizeError(error);
		const code = normalized.code;
		return {
			code: code !== null && OrchardErrorCode[code] !== undefined ? code : errord,
			details: normalized.details,
		};
	}

	private normalizeError(error: any): {code: OrchardErrorCode | null; details?: string} {
		if (error?.code !== undefined && error?.details) {
			return {code: error.code, details: error.details};
		}
		if (typeof error === 'number') {
			return {code: error};
		}
		return {code: null};
	}
}
