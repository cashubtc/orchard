/* Native Dependencies */
import {ScanReaderError} from '@client/modules/scan/classes/scan-reader-error.class';
import {ScanProblem, ScanProgress} from '@client/modules/scan/types/scan.types';

/** Camera errors by name (getUserMedia), as the problem each one shows */
const SCAN_PROBLEMS: Readonly<Record<string, ScanProblem>> = {
	NotAllowedError: 'denied',
	SecurityError: 'denied',
	NotFoundError: 'missing',
	OverconstrainedError: 'missing',
};

/** Why scanning failed: the reader, a blocked or missing camera, or anything else that kept the camera from starting */
export function getScanProblem(error: unknown): ScanProblem {
	if (error instanceof ScanReaderError) return 'reader';
	const name = error instanceof Error ? error.name : '';
	return SCAN_PROBLEMS[name] ?? 'unavailable';
}

/** Whether two readings of an animated code have the same parts in */
export function isSameScanProgress(a: ScanProgress | null, b: ScanProgress | null): boolean {
	return a?.parts === b?.parts && a?.known.join() === b?.known.join();
}
