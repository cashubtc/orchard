/* Application Dependencies */
import {CASHU_METHOD_DISPLAY} from '@client/modules/cashu/constants/cashu.constants';
/* Native Dependencies */
import type {
	EcashActivityProgress,
	EcashMethod,
	EcashMethodDisplay,
} from '@client/modules/ecash/modules/ecash-subsection-wallet/types/ecash-subsection-wallet.types';

/** How a payment reads as it goes: paid, still paying, or failed */
export const ECASH_PAY_TITLES: Readonly<Record<EcashActivityProgress, string>> = {done: 'Paid', open: 'Paying', failed: 'Payment failed'};

/** How each send and receive method shows in its chip, in the method list, and on the screen showing what payers pay to */
export const ECASH_METHOD_DISPLAY: Record<EcashMethod, EcashMethodDisplay> = {
	auto: {
		label: 'AUTO',
		icon: 'auto_awesome',
		svg_icon: false,
		title: 'Detect',
		receive: null,
		send: 'Detect from what you paste',
		request_title: null,
		reusable: false,
		amount: null,
	},
	ecash: {
		label: 'ECASH',
		icon: 'payments',
		svg_icon: false,
		title: 'Token',
		receive: 'Paste or scan a token',
		send: 'Create a token',
		request_title: 'Ecash token',
		reusable: false,
		amount: null,
	},
	bolt11: {
		...CASHU_METHOD_DISPLAY['bolt11'],
		title: 'Invoice',
		receive: 'One-time Lightning invoice',
		send: 'Pay a Lightning invoice',
		request_title: 'Lightning invoice',
		reusable: false,
		amount: 'required',
	},
	bolt12: {
		...CASHU_METHOD_DISPLAY['bolt12'],
		title: 'Offer',
		receive: 'Reusable Lightning offer',
		send: 'Pay a Lightning offer',
		request_title: 'Lightning offer',
		reusable: true,
		amount: 'optional',
	},
	onchain: {
		...CASHU_METHOD_DISPLAY['onchain'],
		title: 'Address',
		receive: 'Bitcoin address',
		send: 'Send to a Bitcoin address',
		request_title: 'Bitcoin address',
		reusable: true,
		amount: 'none',
	},
};
