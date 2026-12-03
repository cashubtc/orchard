/* Application Dependencies */
import {MintInfo} from '@client/modules/mint/classes/mint-info.class';
import {compareUnits} from '@client/modules/local/helpers/unit.helpers';
/* Shared Dependencies */
import {OrchardEcashMint, OrchardNut4Method, OrchardNut5Method} from '@shared/generated.types';

/** Issuing always takes a bolt11 quote, matching the server's issue saga */
const ISSUE_METHOD = 'bolt11';

export class EcashMint implements OrchardEcashMint {
	id: string;
	urls: string[];
	is_orchard: boolean;
	created_at: number;
	info: MintInfo | null;

	/** The host of the mint's first url, port included; null without a public URL */
	public get host(): string | null {
		const url = this.urls[0];
		if (!url) return null;
		try {
			return new URL(url).host;
		} catch {
			return url;
		}
	}

	/** The mint's own name, falling back to its host */
	public get display_name(): string {
		return this.info?.name ?? this.host ?? '';
	}

	/** The mint's icon, from its info */
	public get icon_url(): string | null {
		return this.info?.icon_url ?? null;
	}

	/** Every unit the mint offers, from its minting methods */
	public get units(): string[] {
		return [...new Set((this.info?.nuts.nut4.methods ?? []).map((method) => method.unit))];
	}

	/** The minting methods the wallet receives by; none until info is fetched or while the mint has minting disabled */
	public get mint_methods(): OrchardNut4Method[] {
		const nut4 = this.info?.nuts.nut4;
		if (!nut4 || nut4.disabled) return [];
		return nut4.methods;
	}

	/** The minting methods issuing can use */
	public get issue_methods(): OrchardNut4Method[] {
		return this.mint_methods.filter((method) => method.method === ISSUE_METHOD);
	}

	/** The melting methods the mint pays with; none until info is fetched or while the mint has melting disabled */
	public get melt_methods(): OrchardNut5Method[] {
		const nut5 = this.info?.nuts.nut5;
		if (!nut5 || nut5.disabled) return [];
		return nut5.methods;
	}

	/** Why this mint can't pay out right now, per its NUT-05 settings; null when it can */
	public get melt_blocked(): string | null {
		if (!this.info) return "Waiting for this mint's info";
		if (this.info.nuts.nut5.disabled) return 'Melting is disabled on this mint';
		return null;
	}

	/** Units ecash can be issued in, bitcoin first */
	public get issue_units(): string[] {
		return this.getMintUnits(ISSUE_METHOD);
	}

	/** Why ecash can't be issued from this mint right now, per its NUT-04 settings; null when it can */
	public get issue_blocked(): string | null {
		if (!this.info) return "Waiting for your mint's info";
		if (this.info.nuts.nut4.disabled) return 'Minting is disabled on your mint';
		if (this.issue_methods.length === 0) return 'Your mint offers no Lightning minting';
		return null;
	}

	/** The issuing method for a unit, carrying the mint's limits */
	public getIssueMethod(unit: string): OrchardNut4Method | null {
		return this.getMintMethod(ISSUE_METHOD, unit);
	}

	/** The minting method for a payment method and unit, carrying the mint's limits */
	public getMintMethod(method: string, unit: string): OrchardNut4Method | null {
		return this.mint_methods.find((candidate) => candidate.method === method && candidate.unit === unit) ?? null;
	}

	/** Units the wallet can receive in by a payment method, bitcoin first */
	public getMintUnits(method: string): string[] {
		const units = this.mint_methods.filter((candidate) => candidate.method === method).map((candidate) => candidate.unit);
		return [...new Set(units)].sort(compareUnits);
	}

	/** Whether the mint puts a description on its quotes for a payment method and unit, where NUT-23 or an older mint says so */
	public describesMintQuote(method: string, unit: string): boolean {
		const found = this.getMintMethod(method, unit);
		return !!(found?.options?.description || found?.description);
	}

	/** The melting method for a payment method and unit, carrying the mint's limits */
	public getMeltMethod(method: string, unit: string): OrchardNut5Method | null {
		return this.melt_methods.find((candidate) => candidate.method === method && candidate.unit === unit) ?? null;
	}

	constructor(oem: OrchardEcashMint) {
		this.id = oem.id;
		this.urls = oem.urls;
		this.is_orchard = oem.is_orchard;
		this.created_at = oem.created_at;
		this.info = oem.info ? new MintInfo(oem.info) : null;
	}
}
