/* Core Dependencies */
import {expect} from '@jest/globals';
/* Application Dependencies */
import {CredentialService} from '#server/modules/credential/credential.service';
/* Native Dependencies */
import {ServiceCheckInput} from '#server/modules/service-config/classes/service-check-input.class';
import {SERVICE_DEFINITIONS} from '#server/modules/service-config/constants/service-config.constants';
import {ServiceKind} from '#server/modules/service-config/enums/service-config.enums';
import {ServiceCheckFailure, ServiceCheckTarget} from '#server/modules/service-config/enums/service-test.enums';
import {normalizeServiceConfig, readServiceInput} from '#server/modules/service-config/helpers/service-config.helpers';
import type {ServiceInputValues} from '#server/modules/service-config/types/service-test.types';
/* Local Dependencies */
import {ServiceCheck} from './service-check.class.js';

describe('ServiceCheck', () => {
	/** Input as typed for a service */
	function createInput(service: ServiceKind, values: ServiceInputValues): ServiceCheckInput {
		const definition = SERVICE_DEFINITIONS[service];
		const config = normalizeServiceConfig(service, readServiceInput(definition, values));
		return new ServiceCheckInput(definition, config, new CredentialService(), (field) => field, true);
	}

	/** The checks that apply to typed values, by target */
	function listChecks(service: ServiceKind, values: ServiceInputValues): Partial<Record<ServiceCheckTarget, ServiceCheck>> {
		const checks = ServiceCheck.list(service, createInput(service, values).config);
		return Object.fromEntries(checks.map((check) => [check.target, check]));
	}

	it.each([
		[ServiceKind.bitcoin, 'core', ['rpc']],
		[ServiceKind.lightning, 'lnd', ['rpc']],
		[ServiceKind.lightning, 'cln', ['rpc']],
		[ServiceKind.taproot_assets, 'tapd', ['rpc']],
		[ServiceKind.mint, 'cdk', ['rpc', 'database', 'api', 'metrics']],
		[ServiceKind.mint, 'nutshell', ['rpc', 'database', 'api']],
		[ServiceKind.mint, undefined, ['rpc', 'database', 'api']],
	])('%s of type %s has the checks %p', (service, type, targets) => {
		expect(Object.keys(listChecks(service, {type, metrics: 'http://mint:9000'}))).toEqual(targets);
	});

	it('leaves metrics out of a cdk mint without a metrics URL', () => {
		expect(listChecks(ServiceKind.mint, {type: 'cdk'}).metrics).toBeUndefined();
	});

	it.each([undefined, 'knots', 'toString'])('refuses the type %p on its RPC', (type) => {
		const values = {type, host: 'node', port: '1'};
		const check = listChecks(ServiceKind.bitcoin, values).rpc;
		expect(() => check.validate(createInput(ServiceKind.bitcoin, values), {} as any)).toThrow(
			expect.objectContaining({fields: ['type']}),
		);
	});

	it.each([
		[ServiceKind.bitcoin, {type: 'core', host: 'http://node', port: '8332'}, 'rpc', 'node:8332'],
		[ServiceKind.lightning, {type: 'lnd', host: 'lnd', port: '10009'}, 'rpc', 'lnd:10009'],
		[ServiceKind.mint, {type: 'cdk', host: 'mint', port: '8086'}, 'rpc', 'mint:8086'],
		[ServiceKind.mint, {database: '/data/mint.sqlite3'}, 'database', '/data/mint.sqlite3'],
		[ServiceKind.mint, {database: 'postgres://user:hunter2@db:5432/mint?sslmode=require'}, 'database', 'db:5432/mint'],
		[ServiceKind.mint, {database: 'postgres://user:12/hunter2@db/mint'}, 'database', 'db/mint'],
		[ServiceKind.mint, {database: 'postgres://user:hunter2@/mint?host=/run'}, 'database', null],
		[ServiceKind.mint, {api: 'https://mint.example?token=hunter2'}, 'api', 'https://mint.example/'],
		[ServiceKind.mint, {type: 'cdk', metrics: 'http://mint:9000'}, 'metrics', 'http://mint:9000/metrics'],
	])('%s with %p gives its %s address as %p', (service, values, target, address) => {
		expect(listChecks(service, values)[target].getAddress(createInput(service, values))).toBe(address);
	});

	it.each([
		[ServiceKind.bitcoin, 'core', ServiceCheckFailure.credentials, ['user', 'password']],
		[ServiceKind.bitcoin, 'core', ServiceCheckFailure.certificate, ['host', 'port']],
		[ServiceKind.lightning, 'lnd', ServiceCheckFailure.credentials, ['macaroon']],
		[ServiceKind.lightning, 'lnd', ServiceCheckFailure.certificate, ['cert']],
		[ServiceKind.lightning, 'cln', ServiceCheckFailure.certificate, ['ca', 'cert', 'key']],
		[ServiceKind.lightning, 'cln', ServiceCheckFailure.dropped, ['host', 'port', 'ca', 'cert', 'key']],
		[ServiceKind.taproot_assets, 'tapd', ServiceCheckFailure.credentials, ['macaroon']],
		[ServiceKind.mint, 'cdk', ServiceCheckFailure.certificate, ['mtls', 'ca', 'cert', 'key']],
		[ServiceKind.mint, 'nutshell', ServiceCheckFailure.timeout, ['host', 'port']],
	])('%s of type %s highlights for %s the fields %p', (service, type, failure, fields) => {
		expect(listChecks(service, {type}).rpc.getFailureFields(failure)).toEqual(fields);
	});

	it('highlights the one field of each other mint connection', () => {
		const checks = listChecks(ServiceKind.mint, {type: 'cdk', metrics: 'http://mint:9000'});
		expect(checks.database.getFailureFields(ServiceCheckFailure.credentials)).toEqual(['database']);
		expect(checks.api.getFailureFields(ServiceCheckFailure.credentials)).toEqual(['api']);
		expect(checks.metrics.getFailureFields(ServiceCheckFailure.dropped)).toEqual(['metrics']);
	});
});
