/* Shared Dependencies */
import {ServiceKind} from '@shared/generated.types';

/** Display name of each type a service can have, by the value the server reports */
export const SERVICE_CONFIG_TYPE_NAMES: Record<ServiceKind, Record<string, string>> = {
	[ServiceKind.Bitcoin]: {core: 'Bitcoin Core'},
	[ServiceKind.Lightning]: {lnd: 'LND', cln: 'Core Lightning'},
	[ServiceKind.TaprootAssets]: {tapd: 'tapd'},
	[ServiceKind.Mint]: {cdk: 'CDK', nutshell: 'Nutshell'},
};
