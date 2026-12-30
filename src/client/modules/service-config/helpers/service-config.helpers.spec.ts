/* Local Dependencies */
import {getServiceConfigTypeName, getServiceConfigTypeOptions} from './service-config.helpers';
/* Shared Dependencies */
import {ServiceKind} from '@shared/generated.types';

describe('service config helpers', () => {
	it('names every type a service can have', () => {
		expect(getServiceConfigTypeName(ServiceKind.Bitcoin, 'core')).toBe('Bitcoin Core');
		expect(getServiceConfigTypeName(ServiceKind.Lightning, 'lnd')).toBe('LND');
		expect(getServiceConfigTypeName(ServiceKind.Lightning, 'cln')).toBe('Core Lightning');
		expect(getServiceConfigTypeName(ServiceKind.TaprootAssets, 'tapd')).toBe('tapd');
		expect(getServiceConfigTypeName(ServiceKind.Mint, 'cdk')).toBe('CDK');
		expect(getServiceConfigTypeName(ServiceKind.Mint, 'nutshell')).toBe('Nutshell');
	});

	it('has no name for a missing type or one the service does not have', () => {
		expect(getServiceConfigTypeName(ServiceKind.Mint, null)).toBeNull();
		expect(getServiceConfigTypeName(ServiceKind.Mint, 'lnd')).toBeNull();
	});

	it('lists the types a service can have', () => {
		expect(getServiceConfigTypeOptions(ServiceKind.Mint)).toBe('CDK or Nutshell');
		expect(getServiceConfigTypeOptions(ServiceKind.Bitcoin)).toBe('Bitcoin Core');
	});
});
