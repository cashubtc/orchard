/* Vendor Dependencies */
import {utf8ToBytes} from '@noble/hashes/utils.js';
/* Application Dependencies */
import {UrEncoder} from '@client/modules/ur/classes/ur-encoder.class';
/* Local Dependencies */
import {ScanAssembler} from './scan-assembler.class';

describe('ScanAssembler', () => {
	/** An animated code's parts, as Orchard shows a long token */
	function makeParts(text: string): string[] {
		const encoder = new UrEncoder(utf8ToBytes(text), 150);
		return Array.from({length: encoder.parts}, () => encoder.nextPart().toUpperCase());
	}

	it('hands on a plain code’s text at once, and a single-part UR’s as text', () => {
		const codes = new ScanAssembler();
		expect(codes.add('lnbc1scanned')).toBe('lnbc1scanned');
		expect(codes.add(new UrEncoder(utf8ToBytes('cashuBshort'), 150).nextPart())).toBe('cashuBshort');
		expect(codes.progress).toBeNull();
	});

	it('gathers an animated code part by part, whatever the order, then hands on its text', () => {
		const text = 'cashuB'.padEnd(400, 'x');
		const parts = makeParts(text);
		const codes = new ScanAssembler();
		expect([codes.add(parts[0]), codes.add(parts[0])]).toEqual([null, null]);
		expect(codes.progress).toEqual({parts: 3, known: [0]});
		expect(codes.add(parts[2])).toBeNull();
		expect(codes.progress).toEqual({parts: 3, known: [0, 2]});
		expect(codes.add(parts[1])).toBe(text);
	});

	it('keeps its progress through a part no code can use, and starts over when another animated code shows up', () => {
		const parts = makeParts('cashuB'.padEnd(400, 'x'));
		const codes = new ScanAssembler();
		codes.add(parts[0]);
		expect(codes.add(`${parts[1].slice(0, -1)}${parts[1].endsWith('A') ? 'E' : 'A'}`)).toBeNull();
		expect(codes.progress).toEqual({parts: 3, known: [0]});

		const other = makeParts('cashuB'.padEnd(900, 'y'));
		codes.add(other[1]);
		expect(codes.progress).toEqual({parts: other.length, known: [1]});
	});
});
