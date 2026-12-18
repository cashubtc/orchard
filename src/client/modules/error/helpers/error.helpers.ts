/* Core Dependencies */
import {HttpErrorResponse} from '@angular/common/http';
/* Vendor Dependencies */
import {TimeoutError} from 'rxjs';
/* Native Dependencies */
import {type OrchardError} from '@client/modules/error/types/error.types';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
/* Shared Dependencies */
import {OrchardErrorCode} from '@shared/generated.types';

export interface ErrorInfo {
	readonly title: string;
	readonly description: string;
}

/** Client-side code for failures that never produced an Orchard error; server codes start at 10001 */
export const CONNECTION_ERROR_CODE = 0;
/** The name such a failure carries in place of an Orchard error's */
const CONNECTION_ERROR_NAME = 'OrchardConnectionError';
/** The name a service config error carries in place of an Orchard error's */
const SERVICE_CONFIG_ERROR_NAME = 'OrchardServiceConfigError';

/** Wording by error name, which Orchard sends as an error's message */
const error_messages: Readonly<Partial<Record<string, ErrorInfo>>> = {
	[CONNECTION_ERROR_NAME]: {
		title: 'ORCHARD CONNECTION ERROR',
		description: 'Orchard could not get a usable response from its server. Check that it is running, then retry.',
	},
	[SERVICE_CONFIG_ERROR_NAME]: {
		title: 'SERVICE CONFIGURATION ERROR',
		description: 'This service is off because its configuration is invalid.',
	},
	[OrchardErrorCode.ThrottlerError]: {
		title: 'TOO MANY ATTEMPTS',
		description: 'Too many attempts, please try again later.',
	},
	[OrchardErrorCode.InvalidPasswordError]: {
		title: 'INVALID PASSWORD',
		description: 'That password doesn’t match your account.',
	},
	[OrchardErrorCode.BitcoinRpcError]: {
		title: 'BITCOIN RPC ERROR',
		description: 'Orchard was unable to connect to the bitcoin RPC',
	},
	[OrchardErrorCode.LightningRpcConnectionError]: {
		title: 'LIGHTNING RPC ERROR',
		description: 'Orchard was unable to connect to the lightning RPC',
	},
	[OrchardErrorCode.LightningRpcActionError]: {
		title: 'LIGHTNING RPC ACTION ERROR',
		description: 'A lightning RPC action failed to execute',
	},
	[OrchardErrorCode.MintPublicApiError]: {
		title: 'MINT PUBLIC API ERROR',
		description: 'Orchard was unable to connect to the public mint API',
	},
	[OrchardErrorCode.MintDatabaseConnectionError]: {
		title: 'MINT DATABASE ERROR',
		description: 'Orchard was unable to connect to the mint database',
	},
	[OrchardErrorCode.MintDatabaseSelectError]: {
		title: 'MINT DATABASE SELECT ERROR',
		description: 'Orchard was unable to retrieve data from the mint database',
	},
	[OrchardErrorCode.MintSupportError]: {
		title: 'MINT SUPPORT ERROR',
		description: 'This mint type does not support this feature',
	},
	[OrchardErrorCode.MintRpcConnectionError]: {
		title: 'MINT RPC ERROR',
		description: 'Orchard was unable to connect to the mint RPC',
	},
	[OrchardErrorCode.MintRpcActionError]: {
		title: 'MINT RPC ACTION ERROR',
		description: 'The mint RPC action failed. Check the event log for details.',
	},
	[OrchardErrorCode.MintMetricsError]: {
		title: 'MINT METRICS ERROR',
		description: 'Orchard was unable to reach the mint metrics endpoint',
	},
	[OrchardErrorCode.TaprootAssetsRpcConnectionError]: {
		title: 'TAPROOT ASSETS RPC ERROR',
		description: 'Orchard was unable to connect to the taproot assets RPC',
	},
	[OrchardErrorCode.TaprootAssetsRpcActionError]: {
		title: 'TAPROOT ASSETS RPC ACTION ERROR',
		description: 'A taproot assets RPC action failed to execute',
	},
};

/**
 * Resolve wording shared by error cards and mutation toasts.
 * The code supplies the title; the backend's own diagnostic supplies the description when it sent one,
 * so a message we have no catalog entry for still reaches the operator verbatim.
 */
export function formatOrchardError(error: OrchardError): ErrorInfo {
	const catalog_info = error_messages[error.message];
	const title = catalog_info?.title ?? 'UNKNOWN ERROR';
	const fallback_description = error.message || 'An unexpected error occurred. Check the event log for details.';
	return {
		title,
		description: error.details?.trim() || catalog_info?.description || fallback_description,
	};
}

/** Whether an error holds an Orchard error of this name, which Orchard sends as its message */
export function hasOrchardError(error: unknown, name: OrchardErrorCode): boolean {
	return error instanceof OrchardErrors && error.errors.some((orchard_error) => orchard_error.message === name);
}

/** Whether an error is the interceptor's session failure, which it handles by routing to /auth. */
export function isAuthRedirectError(error: unknown): boolean {
	const type = (error as {type?: unknown} | null | undefined)?.type;
	return type === 'auth_error' || type === 'refresh_error';
}

/** Describes an error that carries no Orchard code, such as an unreachable server, so error pages never render empty. */
export function toConnectionError(error: unknown): OrchardError {
	if (!(error instanceof HttpErrorResponse || error instanceof TimeoutError)) {
		return {
			code: CONNECTION_ERROR_CODE,
			message: CONNECTION_ERROR_NAME,
			details: error instanceof Error ? error.message : undefined,
		};
	}
	return {
		code: CONNECTION_ERROR_CODE,
		message: CONNECTION_ERROR_NAME,
		details: `Orchard's server ${getServerOutcome(error)}. Check that it is running, then retry.`,
	};
}

/** What became of a request to Orchard's server that got no usable answer */
function getServerOutcome(error: HttpErrorResponse | TimeoutError): string {
	if (error instanceof TimeoutError) return 'timed out';
	return error.status ? `responded with HTTP ${error.status} ${error.statusText}`.trim() : 'did not respond';
}

/** A service's config error from service_status as a displayable error, with the server's message verbatim */
export function toServiceConfigError(message: string): OrchardError {
	return {code: CONNECTION_ERROR_CODE, message: SERVICE_CONFIG_ERROR_NAME, details: message};
}

/** A failed request as one displayable error: Orchard's first error, or why its server couldn't be reached */
export function toOrchardError(error: unknown): OrchardError {
	return error instanceof OrchardErrors && error.errors.length ? error.errors[0] : toConnectionError(error);
}

/** A failed request's description for a line under a form: Orchard's own error, or why its server couldn't be reached */
export function getRequestErrorDescription(error: unknown): string {
	return formatOrchardError(error instanceof OrchardErrors ? error.errors[0] : toConnectionError(error)).description;
}

/** A failed request as a toast message: Orchard's own error, or why its server couldn't be reached; null while the session redirect handles it */
export function getRequestErrorMessage(error: unknown): string | null {
	if (isAuthRedirectError(error)) return null;
	if (error instanceof OrchardErrors) return error.errors[0].getFullError();
	return formatOrchardError(toConnectionError(error)).description;
}
