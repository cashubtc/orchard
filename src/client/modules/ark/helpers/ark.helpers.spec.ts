/* Local Dependencies */
import {getArkMovementLabel, parseArkSats} from './ark.helpers';

describe('Ark helpers', () => {
	describe('getArkMovementLabel', () => {
		it('names each Bark subsystem', () => {
			expect(getArkMovementLabel('bark.round', 'refresh')).toBe('Refresh');
			expect(getArkMovementLabel('bark.arkoor', 'send')).toBe('Ark payment');
			expect(getArkMovementLabel('bark.board', 'board')).toBe('Board');
			expect(getArkMovementLabel('bark.offboard', 'offboard')).toBe('Offboard');
			expect(getArkMovementLabel('bark.lightning_send', 'send')).toBe('Lightning send');
			expect(getArkMovementLabel('bark.lightning_receive', 'receive')).toBe('Lightning receive');
			expect(getArkMovementLabel('bark.exit', 'start')).toBe('Exit');
		});

		it('tells an on-chain send apart from an offboard', () => {
			expect(getArkMovementLabel('bark.offboard', 'send_onchain')).toBe('On-chain send');
		});

		it('falls back to the subsystem name for subsystems it does not know', () => {
			expect(getArkMovementLabel('bark.something_new', 'x')).toBe('Something new');
			expect(getArkMovementLabel('', 'mystery')).toBe('mystery');
		});
	});

	describe('parseArkSats', () => {
		it('reads positive whole sats', () => {
			expect(parseArkSats(2100)).toBe(2100);
			expect(parseArkSats('21')).toBe(21);
		});

		it('treats blank, fractional and non-positive input as no amount', () => {
			expect(parseArkSats(null)).toBeNull();
			expect(parseArkSats('')).toBeNull();
			expect(parseArkSats(1.5)).toBeNull();
			expect(parseArkSats(0)).toBeNull();
			expect(parseArkSats(-5)).toBeNull();
		});
	});
});
