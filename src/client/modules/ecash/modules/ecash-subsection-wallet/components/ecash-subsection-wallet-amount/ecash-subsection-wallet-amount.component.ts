/* Core Dependencies */
import {ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal} from '@angular/core';
import {takeUntilDestroyed, toObservable, toSignal} from '@angular/core/rxjs-interop';
import {FormControl, Validators} from '@angular/forms';
/* Vendor Dependencies */
import {MatBottomSheetRef} from '@angular/material/bottom-sheet';
import {map, startWith, switchMap} from 'rxjs';
/* Application Dependencies */
import {OrchardValidators} from '@client/modules/form/validators';
import {applyKeypadKey} from '@client/modules/form/helpers/form-keypad.helpers';
import {getUnitMeta, toDisplayAmount} from '@client/modules/local/helpers/unit.helpers';
import {CashuUnitChip} from '@client/modules/cashu/types/cashu.types';
/* Native Dependencies */
import {EcashAmountLimits} from '@client/modules/ecash/modules/ecash-subsection-wallet/types/ecash-subsection-wallet.types';

@Component({
	selector: 'orc-ecash-subsection-wallet-amount',
	standalone: false,
	templateUrl: './ecash-subsection-wallet-amount.component.html',
	styleUrl: './ecash-subsection-wallet-amount.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EcashSubsectionWalletAmountComponent {
	/** In a bottom sheet the parent's keypad enters the amount and places the unit picker */
	public readonly sheet: boolean = inject(MatBottomSheetRef, {optional: true}) !== null;

	/** The parent's amount in display units; the field owns its validators, the unit's precision and the limits */
	public readonly control = input.required<FormControl<number | null>>();
	public readonly unit = input.required<string>();
	public readonly limits = input<EcashAmountLimits>({min: null, max: null});
	public readonly chips = input<CashuUnitChip[]>([]);
	public readonly disabled = input<boolean>(false);

	public readonly pick = output<string>();

	public readonly text = signal<string>('');

	/** Why the amount can't be used, once it has been edited */
	public readonly errors = toSignal(
		toObservable(this.control).pipe(
			switchMap((control) =>
				control.events.pipe(
					startWith(null),
					map(() => (control.dirty ? control.errors : null)),
				),
			),
		),
		{initialValue: null},
	);

	/** Fraction digits the amount is entered with, e.g. cents for usd */
	public readonly decimals = computed(() => getUnitMeta(this.unit()).decimals);

	constructor() {
		effect(() => this.applyLimits());
		toObservable(this.control)
			.pipe(
				switchMap((control) => control.valueChanges.pipe(startWith(control.value))),
				takeUntilDestroyed(),
			)
			.subscribe((value) => this.followValue(value));
	}

	/* *******************************************************
		Amount
	******************************************************** */

	/** Applies a key from the amount or the keypad, within the unit's precision */
	public onKey(key: string): void {
		if (this.disabled()) return;
		this.setText(applyKeypadKey(this.text(), key, this.decimals()));
	}

	/** Replaces the amount with pasted or retyped text, still held to the unit's precision */
	public onReplace(text: string): void {
		if (this.disabled()) return;
		this.setText([...text].reduce((amount, key) => applyKeypadKey(amount, key, this.decimals()), ''));
	}

	/** Sets the amount from its typed text, as an edit, so a breach of the limits shows */
	private setText(text: string): void {
		const control = this.control();
		this.text.set(text);
		control.markAsDirty();
		control.setValue(text === '' ? null : Number(text));
	}

	/** Shows an amount the parent set or cleared; typed text that reads as the same number stays as typed */
	private followValue(value: number | null): void {
		const text = this.text();
		if (value === (text === '' ? null : Number(text))) return;
		this.text.set(value === null ? '' : value.toLocaleString('en-US', {useGrouping: false, maximumFractionDigits: this.decimals()}));
	}

	/** Holds the amount, entered in display units, to the unit's precision and the limits */
	private applyLimits(): void {
		const unit = this.unit();
		const {min, max} = this.limits();
		const validators = [OrchardValidators.decimals(this.decimals())];
		if (min !== null) validators.push(Validators.min(toDisplayAmount(unit, min)));
		if (max !== null) validators.push(Validators.max(toDisplayAmount(unit, max)));
		const control = this.control();
		control.setValidators(validators);
		control.updateValueAndValidity();
	}
}
