/** Runs work one at a time per key: each waits for the work before it, whether that succeeded or failed, and a key is dropped once its last work settles */
export class CashuWalletKeyedQueue {
	private readonly running = new Map<string, Promise<unknown>>();

	/** Run work after whatever is queued under its key, resolving or failing as the work does */
	public run<T>(key: string, work: () => Promise<T>): Promise<T> {
		const previous = this.running.get(key) ?? Promise.resolve();
		const run = previous.catch(() => undefined).then(work);
		const settled = run.catch(() => undefined);
		this.running.set(key, settled);
		void settled.then(() => {
			if (this.running.get(key) === settled) this.running.delete(key);
		});
		return run;
	}
}
