/* Core Dependencies */
import {X509Certificate, generateKeyPairSync, randomBytes, sign} from 'node:crypto';
/* Vendor Dependencies */
import {DateTime} from 'luxon';

export type TlsCertificate = {cert: Buffer; key: Buffer};

const TAG = {
	integer: 0x02,
	bit_string: 0x03,
	octet_string: 0x04,
	object_id: 0x06,
	utf8_string: 0x0c,
	utc_time: 0x17,
	sequence: 0x30,
	set: 0x31,
	dns_name: 0x82,
	ip_address: 0x87,
	version: 0xa0,
	extensions: 0xa3,
};
const OID_ECDSA_SHA256 = Buffer.from('2a8648ce3d040302', 'hex');
const OID_COMMON_NAME = Buffer.from('550403', 'hex');
const OID_SUBJECT_ALT_NAME = Buffer.from('551d11', 'hex');

/** One DER element: tag, length, then the contents */
function der(tag: number, ...contents: Buffer[]): Buffer {
	const body = Buffer.concat(contents);
	const size = body.length;
	if (size < 0x80) return Buffer.concat([Buffer.from([tag, size]), body]);
	if (size < 0x100) return Buffer.concat([Buffer.from([tag, 0x81, size]), body]);
	return Buffer.concat([Buffer.from([tag, 0x82, size >> 8, size & 0xff]), body]);
}

/** Days from now as a DER UTCTime */
function derTime(days: number): Buffer {
	return der(TAG.utc_time, Buffer.from(DateTime.utc().plus({days}).toFormat("yyLLddHHmmss'Z'")));
}

/** Throwaway self-signed certificate for the given DNS names and raw IP addresses, with its key; Node cannot issue one itself */
export function createTlsCertificate(dns_names: string[], ip_addresses: Buffer[]): TlsCertificate {
	const {publicKey, privateKey} = generateKeyPairSync('ec', {namedCurve: 'P-256'});
	const algorithm = der(TAG.sequence, der(TAG.object_id, OID_ECDSA_SHA256));
	const common_name = der(TAG.sequence, der(TAG.object_id, OID_COMMON_NAME), der(TAG.utf8_string, Buffer.from('orchard-test')));
	const name = der(TAG.sequence, der(TAG.set, common_name));
	const dns_alt_names = dns_names.map((dns) => der(TAG.dns_name, Buffer.from(dns)));
	const ip_alt_names = ip_addresses.map((ip) => der(TAG.ip_address, ip));
	const alt_names = der(TAG.octet_string, der(TAG.sequence, ...dns_alt_names, ...ip_alt_names));
	const extension = der(TAG.sequence, der(TAG.object_id, OID_SUBJECT_ALT_NAME), alt_names);
	const body = der(
		TAG.sequence,
		der(TAG.version, der(TAG.integer, Buffer.from([2]))),
		der(TAG.integer, Buffer.from([1]), randomBytes(8)),
		algorithm,
		name,
		der(TAG.sequence, derTime(-1), derTime(1)),
		name,
		publicKey.export({type: 'spki', format: 'der'}),
		der(TAG.extensions, der(TAG.sequence, extension)),
	);
	const signature = der(TAG.bit_string, Buffer.from([0]), sign('sha256', body, privateKey));
	const certificate = der(TAG.sequence, body, algorithm, signature);
	return {
		cert: Buffer.from(new X509Certificate(certificate).toString()),
		key: Buffer.from(privateKey.export({type: 'pkcs8', format: 'pem'})),
	};
}
