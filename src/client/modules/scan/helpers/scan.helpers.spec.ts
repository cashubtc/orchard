/* Native Dependencies */
import {ScanReaderError} from '@client/modules/scan/classes/scan-reader-error.class';
/* Local Dependencies */
import {getScanProblem, isSameScanProgress} from './scan.helpers';

describe('Scan helpers', () => {
	it('tells a blocked camera from a missing one and from the reader failing, and anything else as unavailable', () => {
		const named = (name: string): DOMException => new DOMException('', name);
		expect([named('NotAllowedError'), named('SecurityError')].map(getScanProblem)).toEqual(['denied', 'denied']);
		expect([named('NotFoundError'), named('OverconstrainedError')].map(getScanProblem)).toEqual(['missing', 'missing']);
		expect(getScanProblem(new ScanReaderError('Aborted'))).toBe('reader');
		expect([named('NotReadableError'), named('AbortError'), 'nope'].map(getScanProblem)).toEqual([
			'unavailable',
			'unavailable',
			'unavailable',
		]);
	});

	it('sees an animated code’s progress as changed only when another part is in', () => {
		expect(isSameScanProgress({parts: 3, known: [0]}, {parts: 3, known: [0]})).toBeTrue();
		expect(isSameScanProgress(null, null)).toBeTrue();
		expect([
			isSameScanProgress({parts: 3, known: [0]}, {parts: 3, known: [0, 2]}),
			isSameScanProgress({parts: 3, known: [0]}, {parts: 4, known: [0]}),
			isSameScanProgress(null, {parts: 3, known: [0]}),
		]).toEqual([false, false, false]);
	});
});
