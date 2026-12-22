/** One connection of a service */
export enum ServiceCheckTarget {
	rpc = 'rpc',
	database = 'database',
	api = 'api',
	metrics = 'metrics',
}

export enum ServiceCheckOutcome {
	connected = 'connected',
	failed = 'failed',
	invalid = 'invalid',
}

/** Why a well-formed connection failed */
export enum ServiceCheckFailure {
	unreachable = 'unreachable',
	dropped = 'dropped',
	timeout = 'timeout',
	certificate = 'certificate',
	credentials = 'credentials',
	unknown = 'unknown',
}
