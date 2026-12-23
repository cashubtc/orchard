export enum UserRole {
	ADMIN = 'admin',
	MANAGER = 'manager',
	READER = 'reader',
	AGENT = 'agent',
}

/**
 * Why a user session ended. A live session has no end reason.
 */
export enum UserSessionEndReason {
	SIGNED_OUT = 'signed_out', // the user signed out
	PASSWORD_CHANGED = 'password_changed', // the user changed their password, which ends every session of the user
	DEACTIVATED = 'deactivated', // an admin deactivated the user, which ends every session of the user
}
