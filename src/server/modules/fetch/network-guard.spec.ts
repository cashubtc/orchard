/* Core Dependencies */
import {promises as dns} from 'dns';
import {expect} from '@jest/globals';
/* Local Dependencies */
import {assertPublicDestination, assertPublicHost, assertPublicUrl, isLocalAddress} from './network-guard.js';

describe('network-guard', () => {
	afterEach(() => jest.restoreAllMocks());

	describe('assertPublicUrl', () => {
		it('rejects non-HTTP schemes', async () => {
			await expect(assertPublicUrl('ftp://example.com')).rejects.toThrow('scheme');
			await expect(assertPublicUrl('file:///etc/passwd')).rejects.toThrow('scheme');
		});

		it('rejects invalid URLs', async () => {
			await expect(assertPublicUrl('not-a-url')).rejects.toThrow('Invalid URL');
		});

		it('rejects URLs pointing to localhost', async () => {
			await expect(assertPublicUrl('http://127.0.0.1/latest')).rejects.toThrow('private/reserved');
		});

		it('rejects URLs pointing to link-local metadata endpoint', async () => {
			await expect(assertPublicUrl('http://169.254.169.254/latest/meta-data/')).rejects.toThrow('private/reserved');
		});

		it('rejects URLs pointing to RFC 1918 ranges', async () => {
			await expect(assertPublicUrl('http://10.0.0.1/')).rejects.toThrow('private/reserved');
			await expect(assertPublicUrl('http://172.16.0.1/')).rejects.toThrow('private/reserved');
			await expect(assertPublicUrl('http://192.168.1.1/')).rejects.toThrow('private/reserved');
		});

		it('rejects blocked metadata hostnames', async () => {
			await expect(assertPublicUrl('http://metadata.google.internal/')).rejects.toThrow('not allowed');
		});

		it('rejects 0.0.0.0', async () => {
			await expect(assertPublicUrl('http://0.0.0.0/')).rejects.toThrow('private/reserved');
		});

		it('rejects bracketed IPv6 URLs in private ranges', async () => {
			await expect(assertPublicUrl('http://[::1]:3322/')).rejects.toThrow('private/reserved');
			await expect(assertPublicUrl('http://[::ffff:169.254.169.254]/')).rejects.toThrow('private/reserved');
			await expect(assertPublicUrl('http://[0:0:0:0:0:ffff:127.0.0.1]/')).rejects.toThrow('private/reserved');
		});
	});

	describe('assertPublicHost', () => {
		it('rejects loopback IPs', async () => {
			await expect(assertPublicHost('127.0.0.1')).rejects.toThrow('private/reserved');
			await expect(assertPublicHost('127.255.255.255')).rejects.toThrow('private/reserved');
		});

		it('rejects RFC 1918 IPs', async () => {
			await expect(assertPublicHost('10.0.0.1')).rejects.toThrow('private/reserved');
			await expect(assertPublicHost('172.16.0.1')).rejects.toThrow('private/reserved');
			await expect(assertPublicHost('192.168.0.1')).rejects.toThrow('private/reserved');
		});

		it('rejects link-local IPs', async () => {
			await expect(assertPublicHost('169.254.169.254')).rejects.toThrow('private/reserved');
		});

		it('rejects carrier-grade NAT range', async () => {
			await expect(assertPublicHost('100.64.0.1')).rejects.toThrow('private/reserved');
		});

		it('rejects IPv6 loopback', async () => {
			await expect(assertPublicHost('::1')).rejects.toThrow('private/reserved');
		});

		it('rejects the IPv6 unspecified address', async () => {
			await expect(assertPublicHost('::')).rejects.toThrow('private/reserved');
		});

		it('rejects IPv6 unique local', async () => {
			await expect(assertPublicHost('fd00::1')).rejects.toThrow('private/reserved');
		});

		it('rejects IPv6 link-local', async () => {
			await expect(assertPublicHost('fe80::1')).rejects.toThrow('private/reserved');
		});

		it.each(['2001:db8::2', '2606:4700:4700::1111', '64:ff9b::101:101'])('allows the public IPv6 host %s', async (host) => {
			expect(await assertPublicHost(host)).toBe(host);
		});

		it.each(['64:ff9b::10.0.0.1', '64:ff9b::a9fe:a9fe', '::10.0.0.1'])('rejects the private IPv4 embedded in %s', async (host) => {
			await expect(assertPublicHost(host)).rejects.toThrow('private/reserved');
		});

		it.each([
			'10.255.255.255',
			'172.16.0.0',
			'172.31.255.255',
			'192.168.255.255',
			'100.64.0.0',
			'100.127.255.255',
			'198.18.0.0',
			'198.19.255.255',
			'192.0.0.255',
			'fc00::',
			'fd00:0:0:0:0:0:0:1',
			'fdff:ffff:ffff:ffff:ffff:ffff:ffff:ffff',
			'fe80::',
			'febf:ffff:ffff:ffff:ffff:ffff:ffff:ffff',
		])('rejects %s, inside a blocked range', async (host) => {
			await expect(assertPublicHost(host)).rejects.toThrow('private/reserved');
		});

		it.each([
			'1.0.0.0',
			'11.0.0.0',
			'172.15.255.255',
			'172.32.0.0',
			'192.169.0.0',
			'100.63.255.255',
			'100.128.0.0',
			'198.17.255.255',
			'198.20.0.0',
			'192.0.1.0',
			'2001:0db8:0000:0000:0000:0000:0000:0002',
			'fbff:ffff:ffff:ffff:ffff:ffff:ffff:ffff',
			'fec0::',
		])('allows %s, just outside a blocked range', async (host) => {
			expect(await assertPublicHost(host)).toBe(host);
		});

		it('allows a dual-stack host whose IPv6 address ends in a small number', async () => {
			jest.spyOn(dns, 'lookup').mockResolvedValue([
				{address: '203.0.113.7', family: 4},
				{address: '2001:db8::2', family: 6},
			] as any);
			expect(await assertPublicHost('mint.example')).toBe('203.0.113.7');
		});

		it('skips validation for .onion hosts', async () => {
			const result = await assertPublicHost('myservice.onion');
			expect(result).toBeNull();
		});

		it('rejects blocked metadata hostnames', async () => {
			await expect(assertPublicHost('metadata.google.internal')).rejects.toThrow('not allowed');
		});

		it('rejects bracketed and full-form IPv4-mapped IPv6 hosts', async () => {
			await expect(assertPublicHost('[::1]')).rejects.toThrow('private/reserved');
			await expect(assertPublicHost('0:0:0:0:0:ffff:127.0.0.1')).rejects.toThrow('private/reserved');
			await expect(assertPublicHost('0:0:0:0:0:ffff:169.254.169.254')).rejects.toThrow('private/reserved');
		});

		it.each(['2130706433', '127.1', '0x7f000001'])('rejects the numeric loopback host %s, resolved as a socket would', async (host) => {
			await expect(assertPublicHost(host)).rejects.toThrow('private/reserved');
		});

		it('checks every address the host resolves to, in either family', async () => {
			jest.spyOn(dns, 'lookup').mockResolvedValue([
				{address: '203.0.113.7', family: 4},
				{address: 'fd00::7', family: 6},
			] as any);
			await expect(assertPublicHost('mint.example')).rejects.toThrow("private/reserved IP 'fd00::7'");
		});

		it('returns null for a host that does not resolve', async () => {
			jest.spyOn(dns, 'lookup').mockRejectedValue(new Error('ENOTFOUND'));
			expect(await assertPublicHost('typo.example')).toBeNull();
		});
	});

	describe('isLocalAddress', () => {
		it.each([
			['http://[2001:db8::2]:3338', false],
			['http://[::1]:3338', true],
			['http://[fe80::1]/', true],
			['http://[fd00::1]/', true],
			['http://localhost:3338', true],
			['http://mint.example', false],
		])('classifies %s as local: %s', (url, local) => {
			expect(isLocalAddress(url)).toBe(local);
		});
	});

	describe('assertPublicDestination', () => {
		it('checks resolved addresses without Tor', async () => {
			jest.spyOn(dns, 'lookup').mockResolvedValue([{address: '10.0.0.7', family: 4}] as any);
			await expect(assertPublicDestination('https://mint.example', false)).rejects.toThrow('private/reserved');
			jest.spyOn(dns, 'lookup').mockRejectedValue(new Error('ENOTFOUND'));
			expect(await assertPublicDestination('https://typo.example', false)).toBe(false);
		});

		it('resolves nothing outside Tor, refusing only what Tor would not carry', async () => {
			const lookup = jest.spyOn(dns, 'lookup');
			expect(await assertPublicDestination('https://mint.example', true)).toBe(true);
			expect(await assertPublicDestination('http://cedarmintq7v3xabcdefghij.onion', true)).toBe(true);
			await expect(assertPublicDestination('http://nutshell:3338', true)).rejects.toThrow('local address');
			await expect(assertPublicDestination('http://mint.lan', true)).rejects.toThrow('local address');
			await expect(assertPublicDestination('http://100.64.0.1', true)).rejects.toThrow('private/reserved');
			await expect(assertPublicDestination('http://metadata.google.internal', true)).rejects.toThrow('not allowed');
			expect(lookup).not.toHaveBeenCalled();
		});

		it('allows a public IPv6 address with and without Tor, and refuses a private one through Tor', async () => {
			expect(await assertPublicDestination('http://[2001:db8::2]:3338', false)).toBe(true);
			expect(await assertPublicDestination('http://[2001:db8::2]:3338', true)).toBe(true);
			await expect(assertPublicDestination('http://[fd00::1]:3338', true)).rejects.toThrow('private/reserved');
		});

		it('refuses onion addresses without Tor, and schemes other than http(s)', async () => {
			await expect(assertPublicDestination('http://cedarmintq7v3xabcdefghij.onion', false)).rejects.toThrow('need a Tor proxy');
			await expect(assertPublicDestination('file:///etc/passwd', true)).rejects.toThrow('scheme');
		});
	});
});
