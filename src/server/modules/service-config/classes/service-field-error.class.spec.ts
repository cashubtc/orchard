/* Core Dependencies */
import {expect} from '@jest/globals';
/* Local Dependencies */
import {ServiceFieldError} from './service-field-error.class.js';

describe('ServiceFieldError', () => {
	it('is an Error that carries which fields caused it', () => {
		const error = new ServiceFieldError('RPC host not configured', ['host']);
		expect(error).toBeInstanceOf(Error);
		expect(error).toBeInstanceOf(ServiceFieldError);
		expect(error.name).toBe('ServiceFieldError');
		expect(error.message).toBe('RPC host not configured');
		expect(error.fields).toEqual(['host']);
	});
});
