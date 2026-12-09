/* Application Dependencies */
import {UrDecoder} from '@client/modules/ur/classes/ur-decoder.class';
/* Native Dependencies */
import {ScanProgress} from '@client/modules/scan/types/scan.types';

/** Scanned texts to the code they make up: a plain one at once, an animated (UR) one once every part is in, starting over when another shows up */
export class ScanAssembler {
	private decoder = new UrDecoder();

	/** How far an animated code has been read, while one is */
	public get progress(): ScanProgress | null {
		const parts = this.decoder.parts;
		return parts > 0 ? {parts, known: this.decoder.known} : null;
	}

	/** The code's text once read whole; null while an animated one is missing parts, or for a part no code can use */
	public add(text: string): string | null {
		if (!UrDecoder.isUr(text)) return text;
		if (!this.decoder.receive(text)) {
			const decoder = new UrDecoder();
			if (decoder.receive(text)) this.decoder = decoder;
		}
		const bytes = this.decoder.result;
		return bytes ? new TextDecoder().decode(bytes) : null;
	}
}
