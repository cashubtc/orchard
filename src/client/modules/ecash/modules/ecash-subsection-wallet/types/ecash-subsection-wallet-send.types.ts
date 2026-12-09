/* Application Dependencies */
import type {PaymentDecoded} from '@client/modules/payment/types/payment.types';
/* Native Dependencies */
import type {EcashMeltQuoteFee} from '@client/modules/ecash/classes/ecash-melt-quote.class';

/** The reading a send melts, or why none of the readings can be paid */
export type EcashSendPick = {option: PaymentDecoded; reason: null} | {option: null; reason: string};

/** One way to pay a melt quote, named and timed for the speed list */
export type EcashPaySpeed = {
	fee: EcashMeltQuoteFee;
	name: string;
	time: string | null;
};
