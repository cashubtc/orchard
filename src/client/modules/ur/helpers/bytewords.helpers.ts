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

/** Bytes as minimal Bytewords, each byte its word's first and last letter, with the bytes' CRC-32 appended */
export function encodeUrBytewords(bytes: Uint8Array): string {
	const checksum = new Uint8Array(4);
	createView(checksum).setUint32(0, getUrCrc32(bytes));
	let encoded = '';
	for (const byte of concatBytes(bytes, checksum)) encoded += UR_BYTEWORDS[byte * 4] + UR_BYTEWORDS[byte * 4 + 3];
	return encoded;
}
