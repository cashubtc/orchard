/* Vendor Dependencies */
import {of, throwError} from 'rxjs';
/* Application Dependencies */
import {OrchardErrors} from '@client/modules/error/classes/error.class';
/* Local Dependencies */
import {checkEcashPreview} from './ecash-subsection-wallet-preview.helpers';

describe('checkEcashPreview', () => {
	it('hands on what the request found', () => {
		const seen: unknown[] = [];
		checkEcashPreview(of(21)).subscribe((check) => seen.push(check));
		expect(seen).toEqual([{preview: 21, error: null}]);
	});

	it("turns a refusal into the server's reason", () => {
		const errors = new OrchardErrors([{message: 'EcashWalletError', extensions: {code: 70001, details: 'No ecash at this mint'}}]);
		const seen: unknown[] = [];
		checkEcashPreview(throwError(() => errors)).subscribe((check) => seen.push(check));
		expect(seen).toEqual([{preview: null, error: 'No ecash at this mint'}]);
	});
});
