/* Application Dependencies */
import type {PaymentDecoded} from '@client/modules/payment/types/payment.types';

/** The reading a send melts, or why none of the readings can be paid */
export type EcashSendPick = {option: PaymentDecoded; reason: null} | {option: null; reason: string};
