/* Core Dependencies */
import {Injectable, Logger} from '@nestjs/common';
/* Application Dependencies */
import type {ServiceKind} from '#server/modules/service-config/enums/service-config.enums';
/* Local Dependencies */
import type {ServiceLifecycleHandler, ServiceLifecyclePhase, ServiceLifecycleStep} from './types/service-lifecycle.types.js';

@Injectable()
export class ServiceLifecycleService {
	private readonly logger = new Logger(ServiceLifecycleService.name);
	private readonly handlers = new Map<ServiceKind, ServiceLifecycleHandler[]>();
	private readonly start_errors = new Map<ServiceKind, Error>();
	private chain: Promise<void> = Promise.resolve();

	/* *******************************************************
		Registry
	******************************************************** */

	/** Add a class's stop and start to its service's restart */
	public register(service: ServiceKind, handler: ServiceLifecycleHandler): void {
		const handlers = this.handlers.get(service) ?? [];
		handlers.push(handler);
		this.handlers.set(service, handlers);
	}

	/** The first start failure of the service's latest restart, or null */
	public getStartError(service: ServiceKind): Error | null {
		return this.start_errors.get(service) ?? null;
	}

	/* *******************************************************
		Restart
	******************************************************** */

	/** Stop the service's handlers, apply the swap, start them again; one restart at a time across all services */
	public restart(service: ServiceKind, swap?: ServiceLifecycleStep): Promise<void> {
		const run = this.chain.catch(() => {}).then(() => this.runRestart(service, swap));
		this.chain = run;
		return run;
	}

	/** One restart: starts still run when the swap fails, which then rejects the restart */
	private async runRestart(service: ServiceKind, swap?: ServiceLifecycleStep): Promise<void> {
		const handlers = [...(this.handlers.get(service) ?? [])].sort((a, b) => a.order - b.order);
		this.start_errors.delete(service);
		for (const handler of [...handlers].reverse()) await this.runStep(service, handler, 'stop');
		let swap_error: unknown = null;
		try {
			await swap?.();
		} catch (error) {
			swap_error = error;
			this.logger.error(`${service} restart: config swap failed: ${error?.message ?? error}`);
		}
		for (const handler of handlers) await this.runStep(service, handler, 'start');
		if (swap_error) throw swap_error;
	}

	/** Run one handler step, logging a failure without stopping the rest */
	private async runStep(service: ServiceKind, handler: ServiceLifecycleHandler, phase: ServiceLifecyclePhase): Promise<void> {
		const step = handler[phase];
		if (!step) return;
		try {
			await step();
		} catch (error) {
			this.logger.error(`${service} restart: ${handler.name} ${phase} failed: ${error?.message ?? error}`);
			if (phase === 'start' && !this.start_errors.has(service)) {
				this.start_errors.set(service, error instanceof Error ? error : new Error(String(error)));
			}
		}
	}
}
