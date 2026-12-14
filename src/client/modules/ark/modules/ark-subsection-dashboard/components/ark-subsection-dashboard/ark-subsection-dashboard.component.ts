/* Core Dependencies */
import {ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {BreakpointObserver, Breakpoints} from '@angular/cdk/layout';
/* Application Dependencies */
import {CrewService} from '@client/modules/crew/services/crew/crew.service';
import {FormPanelService} from '@client/modules/form/services/form-panel';
import {DeviceType} from '@client/modules/layout/types/device.types';
import {deviceTypeFromBreakpoints} from '@client/modules/layout/helpers/device.helpers';
import {OrchardErrors} from '@client/modules/error/classes/error.class';
import {OrchardError} from '@client/modules/error/types/error.types';
import {isAuthRedirectError, toConnectionError} from '@client/modules/error/helpers/error.helpers';
/* Native Dependencies */
import {ArkService} from '@client/modules/ark/services/ark/ark.service';
import {ArkInfo} from '@client/modules/ark/classes/ark-info.class';
import {ArkBalance} from '@client/modules/ark/classes/ark-balance.class';
import {ArkMovement} from '@client/modules/ark/classes/ark-movement.class';
import {ArkVtxo} from '@client/modules/ark/classes/ark-vtxo.class';
import {ArkAction, ArkActionResult} from '@client/modules/ark/types/ark.types';
import {ArkSubsectionDashboardActionComponent} from '@client/modules/ark/modules/ark-subsection-dashboard/components/ark-subsection-dashboard-action/ark-subsection-dashboard-action.component';

@Component({
	selector: 'orc-ark-subsection-dashboard',
	standalone: false,
	templateUrl: './ark-subsection-dashboard.component.html',
	styleUrl: './ark-subsection-dashboard.component.scss',
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArkSubsectionDashboardComponent implements OnInit {
	private readonly arkService = inject(ArkService);
	private readonly crewService = inject(CrewService);
	private readonly formPanelService = inject(FormPanelService);
	private readonly breakpointObserver = inject(BreakpointObserver);
	private readonly destroyRef = inject(DestroyRef);

	public readonly device_type = signal<DeviceType>('desktop');
	public readonly is_admin = signal<boolean>(false);
	public readonly info = signal<ArkInfo | null>(null);
	public readonly balance = signal<ArkBalance | null>(null);
	public readonly movements = signal<ArkMovement[]>([]);
	public readonly vtxos = signal<ArkVtxo[]>([]);
	public readonly include_refresh = signal<boolean>(true);
	public readonly loading_info = signal<boolean>(true);
	public readonly loading_balance = signal<boolean>(true);
	public readonly loading_movements = signal<boolean>(true);
	public readonly loading_vtxos = signal<boolean>(true);
	/** Errors from the wallet, one per distinct code, shown above the dashboard */
	public readonly errors = signal<OrchardError[]>([]);

	public readonly desktop = computed(() => this.device_type() === 'desktop');

	ngOnInit(): void {
		this.crewService.user$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((user) => this.is_admin.set(user?.is_admin ?? false));
		this.breakpointObserver
			.observe([Breakpoints.XSmall, Breakpoints.Small, Breakpoints.Medium])
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe((result) => this.device_type.set(deviceTypeFromBreakpoints(result)));
		this.loadInfo();
		this.loadWallet();
	}

	/* *******************************************************
		Data
	******************************************************** */

	/** Loads the Ark server parameters */
	private loadInfo(): void {
		this.arkService
			.loadArkInfo()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (info) => {
					this.info.set(info);
					this.loading_info.set(false);
				},
				error: (error: unknown) => {
					this.loading_info.set(false);
					this.addError(error);
				},
			});
	}

	/** Loads everything an action can change: balance, movements and VTXOs */
	private loadWallet(): void {
		this.loadBalance();
		this.loadMovements();
		this.loadVtxos();
	}

	/** Loads the wallet balance */
	private loadBalance(): void {
		this.arkService
			.loadArkBalance()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (balance) => {
					this.balance.set(balance);
					this.loading_balance.set(false);
				},
				error: (error: unknown) => {
					this.loading_balance.set(false);
					this.addError(error);
				},
			});
	}

	/** Loads the movements, with or without refreshes as the toggle says */
	private loadMovements(): void {
		this.arkService
			.loadArkMovements(this.include_refresh())
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (movements) => {
					this.movements.set(movements);
					this.loading_movements.set(false);
				},
				error: (error: unknown) => {
					this.loading_movements.set(false);
					this.addError(error);
				},
			});
	}

	/** Loads the VTXOs the wallet holds */
	private loadVtxos(): void {
		this.arkService
			.loadArkVtxos()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe({
				next: (vtxos) => {
					this.vtxos.set(vtxos);
					this.loading_vtxos.set(false);
				},
				error: (error: unknown) => {
					this.loading_vtxos.set(false);
					this.addError(error);
				},
			});
	}

	/** Keeps one error per code, so a wallet that is down shows one card rather than four */
	private addError(error: unknown): void {
		if (isAuthRedirectError(error)) return;
		const incoming = error instanceof OrchardErrors ? error.errors : [toConnectionError(error)];
		this.errors.update((errors) => {
			const known = new Set(errors.map((existing) => existing.code));
			return [...errors, ...incoming.filter((orchard_error) => !known.has(orchard_error.code))];
		});
	}

	/* *******************************************************
		Actions Up
	******************************************************** */

	/** Shows or hides refreshes in the movements table */
	public onIncludeRefresh(include_refresh: boolean): void {
		this.include_refresh.set(include_refresh);
		this.loading_movements.set(true);
		this.loadMovements();
	}

	/** Opens the panel for an action; once the wallet accepts it, the balance, movements and VTXOs are reloaded */
	public onAction(action: ArkAction): void {
		if (!this.is_admin()) return;
		this.formPanelService
			.open<{action: ArkAction; info: ArkInfo | null; balance: ArkBalance | null}, ArkActionResult>(
				ArkSubsectionDashboardActionComponent,
				{data: {action, info: this.info(), balance: this.balance()}},
			)
			.afterClosed()
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe((result) => {
				if (!result) return;
				this.errors.set([]);
				this.loadWallet();
			});
	}
}
