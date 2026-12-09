/* Core Dependencies */
import {ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output, signal} from '@angular/core';
import {takeUntilDestroyed, toObservable} from '@angular/core/rxjs-interop';
/* Vendor Dependencies */
import {MatBottomSheetRef} from '@angular/material/bottom-sheet';
import {switchMap, tap} from 'rxjs';
/* Application Dependencies */
import {FormPanelMotionService} from '@client/modules/form/services/form-panel-motion/form-panel-motion.service';
import {CashuUnitChip} from '@client/modules/cashu/types/cashu.types';
/* Native Dependencies */
import {EcashService} from '@client/modules/ecash/services/ecash/ecash.service';
import {EcashMint} from '@client/modules/ecash/classes/ecash-mint.class';
import {EcashBalance} from '@client/modules/ecash/classes/ecash-balance.class';
import {EcashMintQuote} from '@client/modules/ecash/classes/ecash-mint-quote.class';
import {getEcashMintBalance} from '@client/modules/ecash/modules/ecash-subsection-wallet/helpers/ecash-subsection-wallet.helpers';
import {checkEcashPreview} from '@client/modules/ecash/modules/ecash-subsection-wallet/helpers/ecash-subsection-wallet-preview.helpers';
import {EcashMethod, EcashReceiveTarget} from '@client/modules/ecash/modules/ecash-subsection-wallet/types/ecash-subsection-wallet.types';

@Component({
	selector: 'orc-ecash-subsection-wallet-mint-quote-latest',
	standalone: false,
	templateUrl: './ecash-subsection-wallet-mint-quote-latest.component.html',
	styleUrl: './ecash-subsection-wallet-mint-quote-latest.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
	host: {
		class: 'orc-panel-stack',
	},
})
export class EcashSubsectionWalletMintQuoteLatestComponent {
	private readonly ecashService = inject(EcashService);
	private readonly motion = inject(FormPanelMotionService);

	/** In a bottom sheet the units sit behind a pill; in a side panel they show as chips */
	public readonly sheet: boolean = inject(MatBottomSheetRef, {optional: true}) !== null;

	public readonly method = input.required<EcashMethod>();
	public readonly target = input.required<EcashReceiveTarget>();
	public readonly mints = input.required<EcashMint[]>();
	public readonly balances = input.required<EcashBalance[]>();

	public readonly methods = output<void>();
	/** Each quote shown, for the wallet page to follow */
	public readonly quoted = output<EcashMintQuote>();

	public readonly mint = linkedSignal(() => this.target().mint);
	public readonly unit = linkedSignal(() => this.target().unit);
	public readonly picking = signal<boolean>(false);
	/** The form for a new one on other terms is open, one level deeper */
	public readonly replacing = signal<boolean>(false);
	/** The quote shown; null while it's being opened */
	public readonly quote = signal<EcashMintQuote | null>(null);
	/** Why the quote couldn't be opened */
	public readonly failure = signal<string | null>(null);

	/** The units the mint takes the method in, with what it holds in each */
	public readonly chips = computed((): Required<CashuUnitChip>[] =>
		this.mint()
			.getMintUnits(this.method())
			.map((unit) => ({unit, amount: getEcashMintBalance(this.balances(), this.mint().id, unit) ?? 0})),
	);

	/** In a bottom sheet the units sit behind a pill beside the method, moving the mint to a row of its own */
	public readonly unit_pill = computed(() => this.sheet && this.chips().length > 1);

	/** What the mint holds in the unit */
	public readonly balance = computed(() => getEcashMintBalance(this.balances(), this.mint().id, this.unit()));

	/** Bumped by Try again, to open the same quote again */
	private readonly attempt = signal<number>(0);

	/** What to open: the mint's latest quote for the method in the unit; the same again opens nothing */
	private readonly opening = computed(
		() => ({mint_id: this.mint().id, method: this.method(), unit: this.unit(), attempt: this.attempt()}),
		{equal: (a, b) => a.mint_id === b.mint_id && a.method === b.method && a.unit === b.unit && a.attempt === b.attempt},
	);

	/** Opens the mint's latest quote for the unit picked; picking again drops an open still running */
	constructor() {
		toObservable(this.opening)
			.pipe(
				tap(() => {
					this.quote.set(null);
					this.failure.set(null);
				}),
				switchMap(({mint_id, method, unit}) => checkEcashPreview(this.ecashService.openMintQuote({mint_id, method, unit}))),
				takeUntilDestroyed(),
			)
			.subscribe(({preview, error}) => {
				this.failure.set(error);
				if (preview) this.onShown(preview);
			});
	}

	/* *******************************************************
		Quote
	******************************************************** */

	/** Shows a quote and has the wallet page follow it */
	public onShown(quote: EcashMintQuote): void {
		this.quote.set(quote);
		this.quoted.emit(quote);
	}

	/** Opens the same quote again after a refusal */
	public onRetry(): void {
		this.attempt.update((attempt) => attempt + 1);
	}

	/* *******************************************************
		Mint and unit
	******************************************************** */

	/** Opens the mint list, one level deeper */
	public onOpenMints(): void {
		this.motion.go('forward', () => this.picking.set(true));
	}

	/** Closes the mint list, back to the quote */
	public onCloseMints(): void {
		this.motion.go('back', () => this.picking.set(false));
	}

	/** Receives at another mint taking the method in the unit, opening its latest quote */
	public onPickMint(mint: EcashMint): void {
		this.motion.go('back', () => {
			this.picking.set(false);
			this.mint.set(mint);
		});
	}

	/** Receives in another unit, opening the mint's latest quote in it */
	public onUnit(unit: string): void {
		this.unit.set(unit);
	}

	/* *******************************************************
		Replace
	******************************************************** */

	/** Opens the form for a new one on other terms, one level deeper */
	public onReplace(): void {
		this.motion.go('forward', () => this.replacing.set(true));
	}

	/** Closes the form, back to the quote it would have replaced */
	public onReplaceBack(): void {
		this.motion.go('back', () => this.replacing.set(false));
	}

	/** Shows the new one in place of the old, back from the form */
	public onReplaced(quote: EcashMintQuote): void {
		this.motion.go('back', () => {
			this.replacing.set(false);
			this.onShown(quote);
		});
	}
}
