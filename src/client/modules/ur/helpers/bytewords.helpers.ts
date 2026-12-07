/* Vendor Dependencies */
import {concatBytes, createView} from '@noble/hashes/utils.js';
/* Local Dependencies */
import {getUrCrc32} from './crc32.helpers';

/** The 256 Bytewords, four letters each, in byte order (BCR-2020-012) */
const UR_BYTEWORDS =
	'ableacidalsoapexaquaarchatomauntawayaxisbackbaldbarnbeltbetabias' +
	'bluebodybragbrewbulbbuzzcalmcashcatschefcityclawcodecolacookcost' +
	'cruxcurlcuspcyandarkdatadaysdelidicedietdoordowndrawdropdrumdull' +
	'dutyeacheasyechoedgeepicevenexamexiteyesfactfairfernfigsfilmfish' +
	'fizzflapflewfluxfoxyfreefrogfuelfundgalagamegeargemsgiftgirlglow' +
	'goodgraygrimgurugushgyrohalfhanghardhawkheathelphighhillholyhope' +
	'hornhutsicedideaidleinchinkyintoirisironitemjadejazzjoinjoltjowl' +
	'judojugsjumpjunkjurykeepkenokeptkeyskickkilnkingkitekiwiknoblamb' +
	'lavalazyleaflegsliarlimplionlistlogoloudloveluaulucklungmainmany' +
	'mathmazememomenumeowmildmintmissmonknailnavyneednewsnextnoonnote' +
	'numbobeyoboeomitonyxopenovalowlspaidpartpeckplaypluspoempoolpose' +
	'puffpumapurrquadquizraceramprealredorichroadrockroofrubyruinruns' +
	'rustsafesagascarsetssilkskewslotsoapsolosongstubsurfswantacotask' +
	'taxitenttiedtimetinytoiltombtoystriptunatwinuglyundouniturgeuser' +
	'vastveryvetovialvibeviewvisavoidvowswallwandwarmwaspwavewaxywebs' +
	'whatwhenwhizwolfworkyankyawnyellyogayurtzapszerozestzinczonezoom';

/** Each byte's minimal Byteword: its word's first and last letter */
const UR_MINIMAL_WORDS = Array.from({length: 256}, (_, byte) => UR_BYTEWORDS[byte * 4] + UR_BYTEWORDS[byte * 4 + 3]);
const UR_MINIMAL_BYTES = new Map(UR_MINIMAL_WORDS.map((word, byte) => [word, byte]));

/** Bytes as minimal Bytewords, each byte its word's first and last letter, with the bytes' CRC-32 appended */
export function encodeUrBytewords(bytes: Uint8Array): string {
	const checksum = new Uint8Array(4);
	createView(checksum).setUint32(0, getUrCrc32(bytes));
	let encoded = '';
	for (const byte of concatBytes(bytes, checksum)) encoded += UR_MINIMAL_WORDS[byte];
	return encoded;
}

/** Minimal Bytewords back to their bytes, in any case; null unless every pair is a word and the appended CRC-32 matches */
export function decodeUrBytewords(text: string): Uint8Array | null {
	const lower = text.toLowerCase();
	if (lower.length % 2 !== 0 || lower.length < 10) return null;
	const decoded = new Uint8Array(lower.length / 2);
	for (let index = 0; index < decoded.length; index++) {
		const byte = UR_MINIMAL_BYTES.get(lower.slice(index * 2, index * 2 + 2));
		if (byte === undefined) return null;
		decoded[index] = byte;
	}
	const bytes = decoded.subarray(0, -4);
	return createView(decoded).getUint32(decoded.length - 4) === getUrCrc32(bytes) ? bytes : null;
}
