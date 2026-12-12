/* Core Dependencies */
import {lookup, promises as dns, type LookupAddress, type LookupOptions} from 'dns';
import {URL} from 'url';
import * as net from 'net';

/** An IP range, tagged with its family so IPv4 masks never test IPv6 addresses */
type IpRange = {family: 4 | 6; network: bigint; mask: bigint};

/**
 * RFC 1918, loopback, link-local, and cloud metadata IP ranges
 * that must never be probed by agent-initiated requests (SSRF prevention).
 */
const BLOCKED_CIDRS: IpRange[] = [
	/* 10.0.0.0/8        — RFC 1918 */
	parseCidr('10.0.0.0/8'),
	/* 172.16.0.0/12     — RFC 1918 */
	parseCidr('172.16.0.0/12'),
	/* 192.168.0.0/16    — RFC 1918 */
	parseCidr('192.168.0.0/16'),
	/* 127.0.0.0/8       — Loopback */
	parseCidr('127.0.0.0/8'),
	/* 169.254.0.0/16    — Link-local / cloud metadata */
	parseCidr('169.254.0.0/16'),
	/* 0.0.0.0/8         — "This" network */
	parseCidr('0.0.0.0/8'),
	/* 100.64.0.0/10     — Carrier-grade NAT (RFC 6598) */
	parseCidr('100.64.0.0/10'),
	/* 192.0.0.0/24      — IETF protocol assignments */
	parseCidr('192.0.0.0/24'),
	/* 198.18.0.0/15     — Benchmarking (RFC 2544) */
	parseCidr('198.18.0.0/15'),
	/* ::/128            — IPv6 unspecified */
	parseCidr6('::/128'),
	/* ::1/128           — IPv6 loopback */
	parseCidr6('::1/128'),
	/* fc00::/7          — IPv6 unique local */
	parseCidr6('fc00::/7'),
	/* fe80::/10         — IPv6 link-local */
	parseCidr6('fe80::/10'),
	/* ::ffff:0:0/96     — IPv4-mapped IPv6 */
	parseCidr6('::ffff:0:0/96'),
];

/** IPv6 ranges whose low 32 bits carry an IPv4 address: IPv4-compatible and NAT64 */
const IPV4_EMBEDDING_CIDRS: IpRange[] = [parseCidr6('::/96'), parseCidr6('64:ff9b::/96')];

/** Blocked hostnames that resolve to metadata endpoints */
const BLOCKED_HOSTNAMES = new Set(['metadata.google.internal', 'metadata.google.com', 'instance-data']);

/** Parses an IPv4 CIDR into a network/mask pair as bigints */
function parseCidr(cidr: string): IpRange {
	const [ip_str, prefix_str] = cidr.split('/');
	const prefix = parseInt(prefix_str, 10);
	const mask = (((1n << 32n) - 1n) << BigInt(32 - prefix)) & ((1n << 32n) - 1n);
	return {family: 4, network: ipv4ToBigInt(ip_str) & mask, mask};
}

/** Parses an IPv6 CIDR into a network/mask pair as 128-bit bigints */
function parseCidr6(cidr: string): IpRange {
	const [ip_str, prefix_str] = cidr.split('/');
	const prefix = parseInt(prefix_str, 10);
	const ip = ipv6ToBigInt(ip_str);
	const mask = prefix === 0 ? 0n : ((1n << 128n) - 1n) << BigInt(128 - prefix);
	return {family: 6, network: ip & mask, mask};
}

/** Converts an IPv6 address string to a 128-bit bigint */
function ipv6ToBigInt(ip: string): bigint {
	const expanded = expandIPv6(ip);
	const parts = expanded.split(':');
	let result = 0n;
	for (const part of parts) {
		result = (result << 16n) | BigInt(parseInt(part, 16));
	}
	return result;
}

/** Expands a shorthand IPv6 address to its full 8-group form */
function expandIPv6(ip: string): string {
	/* Handle an embedded IPv4 tail in any form (e.g. ::ffff:127.0.0.1, 0:0:0:0:0:ffff:127.0.0.1) */
	const v4_match = ip.match(/:(\d+\.\d+\.\d+\.\d+)$/);
	if (v4_match) {
		const parts = v4_match[1].split('.').map(Number);
		const hex1 = ((parts[0] << 8) | parts[1]).toString(16);
		const hex2 = ((parts[2] << 8) | parts[3]).toString(16);
		ip = ip.slice(0, -v4_match[1].length) + `${hex1}:${hex2}`;
	}

	if (ip.includes('::')) {
		const sides = ip.split('::');
		const left = sides[0] ? sides[0].split(':') : [];
		const right = sides[1] ? sides[1].split(':') : [];
		const missing = 8 - left.length - right.length;
		const middle = Array(missing).fill('0');
		return [...left, ...middle, ...right].map((g) => g.padStart(4, '0')).join(':');
	}
	return ip
		.split(':')
		.map((g) => g.padStart(4, '0'))
		.join(':');
}

/** Converts an IPv4 string to an unsigned 32-bit bigint */
function ipv4ToBigInt(ip: string): bigint {
	const parts = ip.split('.').map(Number);
	return BigInt(((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0);
}

/** Whether an address of the given family falls within any of the ranges of that family */
function inRanges(family: 4 | 6, value: bigint, ranges: IpRange[]): boolean {
	return ranges.some((range) => range.family === family && (value & range.mask) === range.network);
}

/** Checks whether the given IP (v4 or v6) falls within any blocked CIDR range, including an IPv4 address embedded in IPv6 */
function isBlockedIp(ip: string): boolean {
	if (!ip.includes(':')) return inRanges(4, ipv4ToBigInt(ip), BLOCKED_CIDRS);
	const value = ipv6ToBigInt(ip);
	if (inRanges(6, value, BLOCKED_CIDRS)) return true;
	return inRanges(6, value, IPV4_EMBEDDING_CIDRS) && inRanges(4, value & 0xffffffffn, BLOCKED_CIDRS);
}

/** A host without the brackets a URL puts around an IPv6 address */
export function unbracketHost(host: string): string {
	return host.replace(/^\[|\]$/g, '');
}

/**
 * Resolves a hostname the way a socket will and validates that none of its
 * addresses fall within blocked private/internal ranges. Returns the first
 * resolved address, or null for a .onion host or one that doesn't resolve.
 *
 * @throws Error if the hostname resolves to a blocked IP range
 */
export async function assertPublicHost(raw_host: string): Promise<string | null> {
	const host = unbracketHost(raw_host);
	/* Block known metadata hostnames */
	const lower = host.toLowerCase();
	if (BLOCKED_HOSTNAMES.has(lower)) {
		throw new Error(`Blocked: hostname '${host}' is not allowed`);
	}

	/* If the host is already an IP, check it directly */
	if (net.isIP(host)) {
		if (isBlockedIp(host)) {
			throw new Error(`Blocked: IP '${host}' is in a private/reserved range`);
		}
		return host;
	}

	/* Skip DNS resolution for .onion (resolved via Tor) */
	if (host.endsWith('.onion')) {
		return null;
	}

	/* Resolve with the system resolver sockets use (hosts file, numeric forms, both families) and check every address */
	let addresses: string[];
	try {
		addresses = (await dns.lookup(host, {all: true, order: 'verbatim'})).map((entry) => entry.address);
	} catch {
		return null;
	}

	for (const addr of addresses) {
		if (isBlockedIp(addr)) {
			throw new Error(`Blocked: '${host}' resolves to private/reserved IP '${addr}'`);
		}
	}

	return addresses[0] ?? null;
}

/**
 * DNS lookup for a connection that must stay off private and reserved ranges, checking the addresses it will actually dial;
 * a host that resolves to one fails the connection
 */
export function lookupPublic(
	hostname: string,
	options: LookupOptions,
	callback: (error: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void,
): void {
	lookup(hostname, options, (error, address, family) => {
		if (error) return callback(error, address, family);
		const addresses = Array.isArray(address) ? address.map((entry) => entry.address) : [address];
		const blocked = addresses.find(isBlockedIp);
		if (!blocked) return callback(null, address, family);
		callback(new Error(`Blocked: '${hostname}' resolves to private/reserved IP '${blocked}'`), address, family);
	});
}

/**
 * Whether a URL is sent direct rather than through Tor: localhost, local TLDs, names with no TLD,
 * private or link-local IPv4 ranges, and private or reserved IPv6 addresses
 * @param {string} url - URL to check
 * @returns {boolean} True if the URL is a local address, false otherwise
 */
export function isLocalAddress(url: string): boolean {
	try {
		const parsed = new URL(url);
		const hostname = parsed.hostname.toLowerCase();
		const host = unbracketHost(hostname);
		if (net.isIPv6(host)) return isBlockedIp(host);
		if (hostname === 'localhost' || hostname === '127.0.0.1') return true;
		if (hostname.endsWith('.local') || hostname.endsWith('.internal') || hostname.endsWith('.lan')) return true;
		if (!hostname.includes('.')) return true;
		if (hostname.startsWith('192.168.') || hostname.startsWith('10.')) return true;
		if (hostname.startsWith('169.254.')) return true;
		if (hostname.startsWith('172.')) {
			const second_octet = parseInt(hostname.split('.')[1]);
			if (second_octet >= 16 && second_octet <= 31) {
				return true;
			}
		}
		return false;
	} catch {
		return false;
	}
}

/**
 * Refuses a URL that would reach a private network. Through Tor only what Tor wouldn't carry is refused
 * (hosts sent direct, private IP literals, metadata names), so no hostname is resolved outside Tor;
 * without Tor the host's resolved addresses are checked too.
 * @param {string} url - URL about to be fetched
 * @param {boolean} via_tor - Whether requests go through the Tor proxy
 * @returns {Promise<boolean>} False when the host doesn't resolve, which is only known without Tor
 * @throws Error if the URL is refused
 */
export async function assertPublicDestination(url: string, via_tor: boolean): Promise<boolean> {
	const {protocol, hostname} = new URL(url);
	if (protocol !== 'http:' && protocol !== 'https:') throw new Error(`Blocked: scheme '${protocol}' is not allowed`);
	const host = unbracketHost(hostname);
	if (host.endsWith('.onion')) {
		if (!via_tor) throw new Error('Onion addresses need a Tor proxy; set TOR_PROXY_SERVER');
		return true;
	}
	if (!via_tor) return (await assertPublicHost(host)) !== null;
	if (BLOCKED_HOSTNAMES.has(host.toLowerCase())) throw new Error(`Blocked: hostname '${host}' is not allowed`);
	if (net.isIP(host) && isBlockedIp(host)) throw new Error(`Blocked: IP '${host}' is in a private/reserved range`);
	if (isLocalAddress(url)) throw new Error(`Blocked: '${host}' is a local address`);
	return true;
}

/**
 * Extracts the hostname from a URL string and validates it via assertPublicHost.
 * Returns the resolved IP address on success.
 *
 * @throws Error if the URL is invalid or resolves to a blocked range
 */
export async function assertPublicUrl(url: string): Promise<string | null> {
	let parsed: URL;
	try {
		parsed = new URL(url);
	} catch {
		throw new Error(`Invalid URL: '${url}'`);
	}

	/* Only allow HTTP(S) schemes */
	if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
		throw new Error(`Blocked: scheme '${parsed.protocol}' is not allowed`);
	}

	return await assertPublicHost(parsed.hostname);
}
