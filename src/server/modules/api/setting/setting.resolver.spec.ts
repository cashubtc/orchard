/* Core Dependencies */
import {expect} from '@jest/globals';
import {GraphQLSchemaBuilderModule, GraphQLSchemaFactory} from '@nestjs/graphql';
import {Test} from '@nestjs/testing';
/* Vendor Dependencies */
import {type GraphQLEnumType, type GraphQLSchema, parse, validate} from 'graphql';
/* Application Dependencies */
import '#server/modules/api/api.enums';
import {SERVICE_DEFINITIONS} from '#server/modules/service-config/constants/service-config.constants';
import {getServiceSettingKey} from '#server/modules/service-config/helpers/service-config.helpers';
import {SettingKey} from '#server/modules/setting/setting.enums';
/* Local Dependencies */
import {SettingResolver} from './setting.resolver.js';

const SERVICE_KEYS = Object.values(SERVICE_DEFINITIONS).flatMap(({service, fields}) => [
	getServiceSettingKey(service, 'enabled'),
	...fields.map((field) => getServiceSettingKey(service, field.name)),
]);

describe('SettingResolver', () => {
	let schema: GraphQLSchema;

	/** What the schema has against writing a key */
	function listProblems(key: string): readonly Error[] {
		return validate(schema, parse(`mutation { settings_update(keys: [${key}], values: ["x"]) { key } }`));
	}

	beforeAll(async () => {
		const module_ref = await Test.createTestingModule({imports: [GraphQLSchemaBuilderModule]}).compile();
		schema = await module_ref.get(GraphQLSchemaFactory).create([SettingResolver]);
	});

	it('takes a setting key', () => {
		expect(listProblems('AI_VENDOR')).toEqual([]);
	});

	it('has no key that names a stored service connection', () => {
		const setting_keys: string[] = Object.values(SettingKey);
		const setting_key_type = schema.getType('SettingKey') as GraphQLEnumType;
		SERVICE_KEYS.forEach((key) => {
			expect(setting_keys).not.toContain(key);
			expect(() => setting_key_type.parseValue(key)).toThrow();
			expect(listProblems(JSON.stringify(key))).not.toEqual([]);
		});
	});
});
