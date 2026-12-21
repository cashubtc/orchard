/* Native Dependencies */
import {ServiceCheckFailure} from '#server/modules/service-config/enums/service-test.enums';
import type {ServiceFieldName} from '#server/modules/service-config/types/service-config.types';

/** Time each check has to finish */
export const SERVICE_CHECK_TIMEOUT_MS = 5_000;
/** sqlite waits for a lock synchronously, which would hold up every other check */
export const SERVICE_CHECK_SQLITE_BUSY_MS = 500;
export const SERVICE_DIAGNOSTIC_MAX_LENGTH = 300;
export const SERVICE_REDACTED = '[redacted]';

export const SERVICE_CONNECTED_TITLE = 'Connected';
export const SERVICE_INVALID_TITLE = 'Invalid connection details';
export const SERVICE_FAILURE_TITLES: Record<ServiceCheckFailure, string> = {
	[ServiceCheckFailure.unreachable]: 'Could not connect',
	[ServiceCheckFailure.dropped]: 'Connection dropped',
	[ServiceCheckFailure.timeout]: 'Timed out',
	[ServiceCheckFailure.certificate]: 'Secure connection failed',
	[ServiceCheckFailure.credentials]: 'Access denied',
	[ServiceCheckFailure.unknown]: 'Unexpected answer',
};

/** First match wins; socket errors come first because nothing answered to say more */
export const SERVICE_FAILURE_PATTERNS: [ServiceCheckFailure, RegExp][] = [
	[ServiceCheckFailure.unreachable, /ECONNREFUSED|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|name resolution failed/i],
	[ServiceCheckFailure.timeout, /DEADLINE_EXCEEDED|timed ?out|timeout/i],
	[ServiceCheckFailure.certificate, /certificate|altname|self.signed|\b(SSL|TLS)\b|EPROTO/i],
	[
		ServiceCheckFailure.credentials,
		/UNAUTHENTICATED|PERMISSION_DENIED|permission denied|macaroon|signature mismatch|authentication|password|(HTTP|returned) 40[13]|28P01|28000/i,
	],
	[ServiceCheckFailure.dropped, /ECONNRESET|EPIPE|socket hang up|failed to connect|connection (terminated|dropped)/i],
	[ServiceCheckFailure.unreachable, /UNAVAILABLE|SQLITE_CANTOPEN/i],
];

/** Fields whose values are redacted from everything a check returns */
export const SERVICE_SECRET_FIELDS: ServiceFieldName[] = ['password', 'macaroon', 'key', 'database_key'];

/** How messages name a field an operator typed */
export const SERVICE_FIELD_LABELS: Record<ServiceFieldName, string> = {
	type: 'Service type',
	host: 'RPC host',
	port: 'RPC port',
	user: 'RPC user',
	password: 'RPC password',
	macaroon: 'Macaroon',
	cert: 'Certificate',
	key: 'Client key',
	ca: 'CA certificate',
	mtls: 'mTLS',
	api: 'Public URL',
	database: 'Database',
	database_ca: 'Database CA certificate',
	database_cert: 'Database client certificate',
	database_key: 'Database client key',
	metrics: 'Metrics URL',
};
