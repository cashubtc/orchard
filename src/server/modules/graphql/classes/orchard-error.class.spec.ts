/* Core Dependencies */
import {expect} from '@jest/globals';
/* Native Dependencies */
import {OrchardErrorCode} from '#server/modules/error/error.types';
/* Local Dependencies */
import {OrchardApiError} from './orchard-error.class.js';

describe('OrchardApiError', () => {
	it('names every code in its message, which clients match on, and carries the number in its extensions', () => {
		for (const [name, code] of Object.entries(OrchardErrorCode).filter(([, value]) => typeof value === 'number')) {
			const error = new OrchardApiError(code as OrchardErrorCode);
			expect([error.message, error.extensions.code]).toEqual([name, code]);
		}
	});

	it('adds the details when there are some', () => {
		const error = new OrchardApiError({code: OrchardErrorCode.EcashWalletError, details: 'Mint not found in this wallet'});
		expect(error.extensions).toEqual({code: OrchardErrorCode.EcashWalletError, details: 'Mint not found in this wallet'});
	});
});
