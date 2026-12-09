/* Core Dependencies */
import {ElementRef, Injectable, inject, signal} from '@angular/core';
/* Native Dependencies */
import {FormPanelNav} from '@client/modules/form/services/form-panel/form-panel.types';

/** How one open panel's screens change; the panel's shell provides it and carries the direction as data-nav for the motion styles */
@Injectable()
export class FormPanelMotionService {
	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

	public readonly nav = signal<FormPanelNav | null>(null);

	/** Moves the panel on: a transition still running jumps to its end, a screen reached forward or back starts at its top, then the direction is set for the change to read */
	public go(nav: FormPanelNav, change: () => void): void {
		for (const animation of this.host.nativeElement.getAnimations({subtree: true})) {
			if (animation.effect?.getTiming().iterations !== Infinity) animation.finish();
		}
		if (nav !== 'inplace') this.host.nativeElement.parentElement?.scrollTo({top: 0});
		this.nav.set(nav);
		change();
	}
}
