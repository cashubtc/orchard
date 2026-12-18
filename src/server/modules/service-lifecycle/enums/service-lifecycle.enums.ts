/** Position of a handler in a restart: starts run ascending, stops descending */
export enum ServiceLifecycleOrder {
	backend = 0,
	client = 10,
	cache = 20,
	analytics = 30,
}
