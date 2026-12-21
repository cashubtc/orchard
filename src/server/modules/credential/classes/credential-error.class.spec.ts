/* Core Dependencies */
import {expect} from '@jest/globals';
/* Local Dependencies */
import {CredentialError} from './credential-error.class.js';

describe('CredentialError', () => {
	it('is an Error that carries which credential failed', () => {
		const error = new CredentialError('LND macaroon', 'Cannot read LND macaroon');
		expect(error).toBeInstanceOf(Error);
		expect(error).toBeInstanceOf(CredentialError);
		expect(error.name).toBe('CredentialError');
		expect(error.credential).toBe('LND macaroon');
		expect(error.message).toBe('Cannot read LND macaroon');
	});
});
