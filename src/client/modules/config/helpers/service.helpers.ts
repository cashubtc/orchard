/* Core Dependencies */
import {effect, untracked, type Signal} from '@angular/core';
/* Vendor Dependencies */
import type {Subscription} from 'rxjs';

/** Start a service's work each time its flag turns on; stop it when the flag turns off or the caller is destroyed. */
export function followService(enabled: Signal<boolean>, start: () => Subscription): void {
	effect((onCleanup) => {
		if (!enabled()) return;
		const subscription = untracked(start);
		onCleanup(() => subscription.unsubscribe());
	});
}
