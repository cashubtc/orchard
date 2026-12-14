/* Core Dependencies */
import {Pipe, PipeTransform} from '@angular/core';
/* Application Dependencies */
import {SettingDeviceService} from '@client/modules/settings/services/setting-device/setting-device.service';
/* Native Dependencies */
import {getUnitMeta, getUnitSignFor, toDisplayAmountFor} from '@client/modules/local/helpers/unit.helpers';
import type {UnitMeta, UnitSign} from '@client/modules/local/types/unit.types';

@Pipe({
	name: 'localAmount',
	standalone: false,
	pure: true,
})
export class LocalAmountPipe implements PipeTransform {
	constructor(private settingDeviceService: SettingDeviceService) {}

	transform(amount: number | null, unit: string, section?: string, abbreviate: boolean = false, unitless: boolean = false): string {
		if (amount === null || amount === undefined) return '';
		const locale = this.settingDeviceService.getLocale();
		const meta = getUnitMeta(unit);
		const sign = getUnitSignFor(meta, this.settingDeviceService.getCurrency());

		if (meta.family === 'fiat') return this.transformFiat(amount, meta, locale, sign, section, abbreviate, unitless);
		const display_amount = toDisplayAmountFor(meta, amount);
		if (meta.decimals > 0) return this.transformBtc(display_amount, locale, meta);
		return this.transformWhole(display_amount, locale, sign, abbreviate, unitless);
	}

	/**
	 * Abbreviates a number with K/M/B suffixes
	 */
	private abbreviateAmount(value: number, locale: string): string {
		const abs_value = Math.abs(value);
		if (abs_value >= 1_000_000_000) {
			return (value / 1_000_000_000).toLocaleString(locale, {maximumFractionDigits: 1}) + 'b';
		}
		if (abs_value >= 1_000_000) {
			return (value / 1_000_000).toLocaleString(locale, {maximumFractionDigits: 1}) + 'm';
		}
		if (abs_value >= 1_000) {
			return (value / 1_000).toLocaleString(locale, {maximumFractionDigits: 1}) + 'k';
		}
		return value.toLocaleString(locale);
	}

	private transformWhole(amount: number, locale: string, sign: UnitSign, abbreviate: boolean, unitless: boolean): string {
		const amount_string = abbreviate ? this.abbreviateAmount(amount, locale) : amount.toLocaleString(locale);
		return unitless ? amount_string : this.formatSigned(amount_string, sign);
	}

	private transformBtc(amount: number, locale: string, meta: UnitMeta): string {
		const btc_string = amount.toLocaleString(locale, {minimumFractionDigits: meta.decimals, maximumFractionDigits: meta.decimals});
		return this.formatStandard(btc_string, meta.code);
	}

	private transformFiat(
		amount: number,
		meta: UnitMeta,
		locale: string,
		sign: UnitSign,
		section?: string,
		abbreviate: boolean = false,
		unitless: boolean = false,
	): string {
		let fiat_amount = amount;
		/* Mint amounts arrive in minor units (215 -> 2.15); other sections pass values already converted */
		if (section === 'mint' || section === undefined) fiat_amount = toDisplayAmountFor(meta, amount);
		const fiat_amount_string = abbreviate
			? this.abbreviateAmount(fiat_amount, locale)
			: fiat_amount.toLocaleString(locale, {minimumFractionDigits: meta.decimals, maximumFractionDigits: meta.decimals});
		return unitless ? fiat_amount_string : this.formatSigned(fiat_amount_string, sign);
	}

	private formatSigned(amount_string: string, sign: UnitSign): string {
		return sign.before ? this.formatPreceding(amount_string, sign.text) : this.formatStandard(amount_string, sign.text);
	}

	private formatStandard(amount_string: string, unit: string): string {
		return `
			<span class="orc-amount-standard">
				<span class="orc-amount">
					${amount_string}
				</span>
				<span class="orc-unit">
					${this.escapeHtml(unit)}
				</span>
			</span>
		`;
	}

	private formatPreceding(amount_string: string, unit: string): string {
		return `
        <span class="orc-amount-preceding">
            <span class="orc-unit">
                ${this.escapeHtml(unit)}
            </span>
            <span class="orc-amount">
                ${amount_string}
            </span>
        </span>
        `;
	}

	/** Escapes HTML special characters */
	private escapeHtml(text: string): string {
		return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
	}
}
