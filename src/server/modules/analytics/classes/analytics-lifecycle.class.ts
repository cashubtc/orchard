/* Core Dependencies */
import {AsyncLocalStorage} from 'node:async_hooks';

const INTERRUPTED_MESSAGE = 'Analytics interrupted by a service configuration change';
const ANALYTICS_DRAIN_TIMEOUT_MS = 5_000;

/** Coordinates a service restart with analytics backfills and the node identity they write under */
export class AnalyticsLifecycle {
	private paused = false;
	private current_generation = 0;
	private readonly active = new Set<Promise<void>>();
	private readonly run_generation = new AsyncLocalStorage<number>();

	/** Track a backfill so a restart can wait for it; skipped while paused */
	public async run(action: () => Promise<void>): Promise<void> {
		if (this.paused) return;
		const task = this.run_generation.run(this.current_generation, action);
		this.active.add(task);
		try {
			await task;
		} finally {
			this.active.delete(task);
		}
	}

	/** Refuse new work, mark running work stale, and wait for it to settle, at most ANALYTICS_DRAIN_TIMEOUT_MS */
	public async pause(): Promise<void> {
		this.paused = true;
		this.current_generation++;
		let timer: NodeJS.Timeout;
		const timeout = new Promise<void>((resolve) => (timer = setTimeout(resolve, ANALYTICS_DRAIN_TIMEOUT_MS)));
		await Promise.race([Promise.allSettled([...this.active]), timeout]);
		clearTimeout(timer);
	}

	/** Allow work again under a new generation */
	public resume(): void {
		this.current_generation++;
		this.paused = false;
	}

	/** Throw while paused, or inside a run a restart has passed, so a late run stops before it writes */
	public assertActive(): void {
		if (this.paused) throw new Error(INTERRUPTED_MESSAGE);
		const generation = this.run_generation.getStore();
		if (generation !== undefined && generation !== this.current_generation) throw new Error(INTERRUPTED_MESSAGE);
	}

	/** Await a fetch, throwing if a restart began meanwhile, so an identity fetched across it is not cached */
	public async load<T>(fetch: () => Promise<T>): Promise<T> {
		const generation = this.current_generation;
		const result = await fetch();
		if (generation !== this.current_generation) throw new Error(INTERRUPTED_MESSAGE);
		return result;
	}
}
