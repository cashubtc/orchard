/* Core Dependencies */
import {unescape} from 'node:querystring';

/* Vendor Dependencies */
import {GRAPHQL_MAX_INT} from 'graphql';

/* Native Dependencies */
import {ServiceCheckFailure} from '#server/modules/service-config/enums/service-test.enums';
import {
	SERVICE_CHECK_TIMEOUT_MS,
	SERVICE_DIAGNOSTIC_MAX_LENGTH,
	SERVICE_FAILURE_PATTERNS,
	SERVICE_REDACTED,
} from '#server/modules/service-config/constants/service-test.constants';
import {redactServiceUrlCredentials} from '#server/modules/service-config/helpers/service-config.helpers';
import type {ServiceCheckAnswer, ServiceCheckIdentity} from '#server/modules/service-config/types/service-test.types';

// Upstream text can be of any length, so every pattern here has to stay linear

/** Upstream code and message of a failed check, not yet redacted */
export function describeServiceError(error: unknown): string {
	if (!(error instanceof Error)) return String(error);
	if (error.name === 'AbortError') return `timed out after ${SERVICE_CHECK_TIMEOUT_MS}ms`;
	const code = (error as NodeJS.ErrnoException).code;
	// grpc-js leaves this label at the end even when it has no note
	const message = error.message.replace(/(?<!\s)\s*Resolution note:\s*$/, '');
	// gRPC codes are numbers its messages already start with
	if (typeof code !== 'string' || message.includes(code)) return message;
	return message ? `${code}: ${message}` : code;
}

/** Failure class of a described error; URLs are ignored since a host name can contain any word */
export function classifyServiceFailure(description: string): ServiceCheckFailure {
	const text = description.replace(/\b\w+:\/\/\S+/g, '');
	return SERVICE_FAILURE_PATTERNS.find(([, pattern]) => pattern.test(text))?.[0] ?? ServiceCheckFailure.unknown;
}

/** Text safe to return: no secrets, PEM blocks, URL credentials or query strings, and limited in length */
export function redactServiceDiagnostic(text: string, secrets: string[] = []): string {
	const without_secrets = secrets
		.filter(Boolean)
		.sort((a, b) => b.length - a.length)
		.reduce((result, secret) => result.replace(getSecretPattern(secret), SERVICE_REDACTED), text)
		.replace(/-----BEGIN[\s\S]*?(-----END[^-]*-----|$)/g, SERVICE_REDACTED);
	const redacted = redactServiceUrlCredentials(without_secrets)
		.replace(/(:\/\/[^\s"?]*)(\?[^\s"]*)?/g, '$1')
		.replace(/\s+/g, ' ')
		.trim();
	if (redacted.length <= SERVICE_DIAGNOSTIC_MAX_LENGTH) return redacted;
	return `${redacted.slice(0, SERVICE_DIAGNOSTIC_MAX_LENGTH - 1)}…`;
}

/** Passwords a connection URL carries, as written and decoded; none when it is not a URL */
export function getServiceUrlPasswords(value: string | undefined): string[] {
	if (!value || !URL.canParse(value)) return [];
	const url = new URL(value);
	return [url.password, unescape(url.password), url.searchParams.get('password')].filter(Boolean);
}

/** Identity fields of the expected type, redacted; the far side can put anything in them */
export function sanitizeServiceIdentity(answer: ServiceCheckAnswer, secrets: string[] = []): ServiceCheckIdentity {
	const readText = (value: unknown): string | null =>
		typeof value === 'string' && value ? redactServiceDiagnostic(value, secrets) : null;
	const height = answer.block_height;
	return {
		name: readText(answer.name),
		version: readText(answer.version),
		network: readText(answer.network),
		block_height: Number.isInteger(height) && Number(height) >= 0 && Number(height) <= GRAPHQL_MAX_INT ? Number(height) : null,
	};
}

/** Matches a secret; a short one only as a whole word, so it can't garble the rest of the text */
function getSecretPattern(secret: string): RegExp {
	const escaped = secret.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	return new RegExp(secret.length < 8 ? `(?<!\\w)${escaped}(?!\\w)` : escaped, 'g');
}
