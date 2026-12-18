export type ServiceLifecycleStep = () => void | Promise<void>;

type ServiceLifecycleBase = {
	name: string;
	order: number;
};

export type ServiceLifecycleHandler = ServiceLifecycleBase &
	({stop: ServiceLifecycleStep; start?: ServiceLifecycleStep} | {stop?: ServiceLifecycleStep; start: ServiceLifecycleStep});

export type ServiceLifecyclePhase = 'stop' | 'start';
