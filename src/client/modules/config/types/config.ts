/* Shared Dependencies */
import type {OrchardServiceStatus} from '@shared/generated.types';

export type ServiceStatusResponse = {
	service_status: OrchardServiceStatus[];
};

export type Config = {
	mode: {
		production: boolean;
		dev_auth_bypass: boolean;
		version: string;
	};
	api: {
		proxy: string;
		path: string;
	};
	bitcoin: {
		enabled: boolean;
		error: string | null;
	};
	lightning: {
		enabled: boolean;
		error: string | null;
	};
	taproot_assets: {
		enabled: boolean;
		error: string | null;
	};
	mint: {
		enabled: boolean;
		error: string | null;
		type: string;
		critical_path: string;
		database_type: string;
		metrics: boolean;
	};
	constants: {
		epoch_start: number;
		taproot_group_keys: {
			usdt: string;
		};
	};
};
