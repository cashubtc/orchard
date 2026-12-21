/* Core Dependencies */
import {Injectable} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
/* Native Dependencies */
import {CredentialError} from '#server/modules/credential/classes/credential-error.class';

@Injectable()
export class CredentialService {
	constructor() {}

	/** PEM or certificate bytes from a file path, a base64 value or inline text; undefined when empty, throws when unloadable */
	public loadPemOrPath(value: string | undefined, name: string): Buffer | undefined {
		if (!value) return undefined;
		// File path
		if (this.isProbablyPath(value)) return this.readPath(value, name);
		// base64:... or b64:...
		const b64_prefix = value.match(/^(base64|b64):/i);
		if (b64_prefix) return Buffer.from(value.slice(b64_prefix[0].length), 'base64');
		// Inline PEM (supports escaped newlines)
		const normalized = this.normalizeNewlines(value);
		if (normalized.includes('-----BEGIN ')) return Buffer.from(normalized, 'utf8');
		// Raw base64 without prefix, accepted when the decoded length fits
		const buf = Buffer.from(value, 'base64');
		if (buf.length > 0 && Math.abs(buf.length * 1.37 - value.length) < value.length * 0.2) return buf;
		// Fallback: treat as inline text
		return Buffer.from(normalized, 'utf8');
	}

	/** Macaroon as lowercase hex from a file path, a hex or base64 value; undefined when not set, throws when unloadable or empty */
	public loadMacaroonHex(value: string | undefined, name: string): string | undefined {
		if (!value) return undefined;
		const macaroon_hex = this.decodeMacaroonHex(value, name);
		if (!macaroon_hex) throw new CredentialError(name, `${name} is empty — check the file or value`);
		return macaroon_hex;
	}

	/** Macaroon bytes as lowercase hex, possibly empty */
	private decodeMacaroonHex(value: string, name: string): string {
		// File path
		if (this.isProbablyPath(value)) return this.readPath(value, name).toString('hex');
		// hex:... prefix
		if (/^hex:/i.test(value)) {
			const hex = value.slice(4);
			if (!/^[0-9a-fA-F]+$/.test(hex)) {
				throw new CredentialError(name, `${name} has a hex: prefix but contains invalid hex characters`);
			}
			return hex.toLowerCase();
		}
		// base64:... or b64:...
		const b64_prefix = value.match(/^(base64|b64):/i);
		if (b64_prefix) return Buffer.from(value.slice(b64_prefix[0].length), 'base64').toString('hex');
		// Bare hex
		if (/^[0-9a-fA-F]+$/.test(value) && value.length % 2 === 0) return value.toLowerCase();
		// Bare base64
		return Buffer.from(value, 'base64').toString('hex');
	}

	private normalizeNewlines(value: string): string {
		return value.replace(/\\n/g, '\n');
	}

	private isProbablyPath(value: string): boolean {
		if (!value) return false;
		if (value.startsWith('file://')) return true;
		if (path.isAbsolute(value)) return true;
		if (value.startsWith('./') || value.startsWith('../')) return true;
		try {
			return fs.existsSync(value);
		} catch {
			return false;
		}
	}

	/** File contents, or a CredentialError naming the credential, the path and the file system's reason */
	private readPath(value: string, name: string): Buffer {
		const file_path = value.startsWith('file://') ? value.replace(/^file:\/\//, '') : value;
		try {
			return fs.readFileSync(file_path);
		} catch (error) {
			const reason = (error as NodeJS.ErrnoException).code ?? (error as Error).message;
			throw new CredentialError(name, `Cannot read ${name} at "${file_path}" (${reason}) — check the path and its permissions`);
		}
	}
}
