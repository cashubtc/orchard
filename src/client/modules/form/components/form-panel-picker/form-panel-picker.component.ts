/* Core Dependencies */
import {
	ChangeDetectionStrategy,
	Component,
	Injector,
	OnDestroy,
	TemplateRef,
	ViewContainerRef,
	afterNextRender,
	computed,
	contentChild,
	effect,
	inject,
	input,
	output,
	signal,
	untracked,
	viewChild,
} from '@angular/core';
import {Overlay, OverlayRef} from '@angular/cdk/overlay';
import {TemplatePortal} from '@angular/cdk/portal';
/* Vendor Dependencies */
import {MatBottomSheetRef} from '@angular/material/bottom-sheet';
import {filter} from 'rxjs';

@Component({
	selector: 'orc-form-panel-picker',
	standalone: false,
	templateUrl: './form-panel-picker.component.html',
	styleUrl: './form-panel-picker.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormPanelPickerComponent implements OnDestroy {
	private readonly overlay = inject(Overlay);
	private readonly view_container_ref = inject(ViewContainerRef);
	private readonly injector = inject(Injector);

	/** In a bottom sheet the list rises as a second sheet over it; in a side panel it takes the panel, with a way back */
	public readonly sheet: boolean = inject(MatBottomSheetRef, {optional: true}) !== null;

	public readonly title = input.required<string>();
	public readonly caption = input<string | null>(null);
	public readonly open = input<boolean>(false);

	public readonly close = output<void>();

	/** The list runs past the sheet, so it scrolls under an edge and fades out */
	public readonly overflowing = signal<boolean>(false);
	/** The sheet is dropping away; it leaves the page once it's down */
	public readonly closing = signal<boolean>(false);

	/** In a side panel the open list takes the panel, so the screen under it steps away */
	public readonly covering = computed(() => !this.sheet && this.open());

	/** The rows, built only while the list shows */
	public readonly rows = contentChild(TemplateRef);

	private readonly sheet_template = viewChild.required<TemplateRef<unknown>>('sheet_panel');

	private overlay_ref: OverlayRef | null = null;
	private opener: HTMLElement | null = null;

	/** Raises or drops the sheet as the list opens and closes; in a side panel, focus goes back to what opened the list */
	constructor() {
		effect(() => {
			const open = this.open();
			untracked(() => {
				if (this.sheet) return open ? this.attach() : this.detach();
				return open ? this.capture() : this.restore();
			});
		});
	}

	/* *******************************************************
		Side panel
	******************************************************** */

	/** Remembers what had focus as the list opens, before the list takes it */
	private capture(): void {
		this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
	}

	/** Hands focus back once the screen under the list is live again; the list's own trap tries while that screen is still inert */
	private restore(): void {
		const opener = this.opener;
		this.opener = null;
		if (opener) afterNextRender(() => opener.focus(), {injector: this.injector});
	}

	/* *******************************************************
		Sheet
	******************************************************** */

	/** Slides the list up from the bottom of the screen, over the sheet; one still dropping away is gone at once */
	private attach(): void {
		if (this.closing()) this.dispose();
		if (this.overlay_ref) return;
		this.overlay_ref = this.overlay.create({
			positionStrategy: this.overlay.position().global().bottom('0').centerHorizontally(),
			width: '100%',
			hasBackdrop: true,
			backdropClass: ['cdk-overlay-dark-backdrop', 'orc-motion-scrim'],
			scrollStrategy: this.overlay.scrollStrategies.block(),
		});
		this.overlay_ref.attach(new TemplatePortal(this.sheet_template(), this.view_container_ref));
		this.overlay_ref.backdropClick().subscribe(() => this.close.emit());
		this.overlay_ref
			.keydownEvents()
			.pipe(filter((event) => event.key === 'Escape'))
			.subscribe(() => this.close.emit());
		afterNextRender(() => this.measure(), {injector: this.injector});
	}

	/** Checks whether the list scrolls */
	private measure(): void {
		const list = this.overlay_ref?.overlayElement.querySelector('.form-panel-picker-list');
		this.overflowing.set(!!list && list.scrollHeight > list.clientHeight);
	}

	/** Drops the sheet away as its scrim fades */
	private detach(): void {
		if (!this.overlay_ref || this.closing()) return;
		this.closing.set(true);
		this.overlay_ref.detachBackdrop();
	}

	/** Takes the list off the page once its sheet is down */
	public onSheetAnimationEnd(event: AnimationEvent): void {
		if (this.closing() && event.target === event.currentTarget) this.dispose();
	}

	/** Takes the list away */
	private dispose(): void {
		this.overlay_ref?.dispose();
		this.overlay_ref = null;
		this.closing.set(false);
		this.overflowing.set(false);
	}

	/* *******************************************************
		Destroy
	******************************************************** */

	ngOnDestroy(): void {
		this.dispose();
	}
}
