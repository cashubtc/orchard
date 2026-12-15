/* Vendor Dependencies */
import {Observable, catchError, map, of} from 'rxjs';
/* Application Dependencies */
import {getRequestErrorDescription} from '@client/modules/error/helpers/error.helpers';
/* Native Dependencies */
import {EcashPreviewCheck} from '@client/modules/ecash/modules/ecash-subsection-wallet/types/ecash-subsection-wallet.types';

/**
 * A preview request as a check, so a refusal is something to show rather than an error to handle
 * @param {Observable<T>} request - The preview request
 * @returns {Observable<EcashPreviewCheck<T>>} The preview, or the server's reason as text
 */
export function checkEcashPreview<T>(request: Observable<T>): Observable<EcashPreviewCheck<T>> {
	return request.pipe(
		map((preview): EcashPreviewCheck<T> => ({preview, error: null})),
		catchError((error: unknown) => of<EcashPreviewCheck<T>>({preview: null, error: getRequestErrorDescription(error)})),
	);
}
