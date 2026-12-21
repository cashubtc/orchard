/** A credential that is set but cannot be loaded; `credential` names which one */
export class CredentialError extends Error {
	public readonly credential: string;

	constructor(credential: string, message: string) {
		super(message);
		this.name = 'CredentialError';
		this.credential = credential;
	}
}
