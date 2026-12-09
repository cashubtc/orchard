/* Core Dependencies */
import {expect} from '@jest/globals';
/* Application Dependencies */
import {ROLES_KEY} from '#server/modules/auth/decorators/auth.decorator';
import {UserRole} from '#server/modules/user/user.enums';
/* Local Dependencies */
import {MintDatabaseResolver} from './mintdatabase.resolver.js';

describe('MintDatabaseResolver role metadata', () => {
	it.each(['mint_database_backup', 'mint_database_restore'] as const)('%s is admin-only', (method) => {
		const roles = Reflect.getMetadata(ROLES_KEY, MintDatabaseResolver.prototype[method]);
		expect(roles).toEqual([UserRole.ADMIN]);
	});
});
