/* Core Dependencies */
import {Test, TestingModule} from '@nestjs/testing';
import {expect} from '@jest/globals';
/* Local Dependencies */
import type {GqlThrottlerGuard as GqlThrottlerGuardType} from './throttler.guard.js';

// CJS throttler can't require ESM @nestjs/common under Jest on Node 22; drop when Node 22 leaves CI.
if (Number(process.versions.node.split('.')[0]) < 24) {
	jest.unstable_mockModule('@nestjs/throttler', () => ({ThrottlerGuard: class {}, ThrottlerStorage: Symbol('ThrottlerStorage')}));
}

const {ThrottlerStorage} = await import('@nestjs/throttler');
const {GqlThrottlerGuard} = await import('./throttler.guard.js');

describe('GqlThrottlerGuard', () => {
	let guard: GqlThrottlerGuardType;

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				GqlThrottlerGuard,
				{
					provide: ThrottlerStorage,
					useValue: {increment: jest.fn().mockResolvedValue({totalHits: 1, timeToExpire: 60})},
				},
				{provide: 'THROTTLER:MODULE_OPTIONS', useValue: {throttlers: [{name: 'default', ttl: 60, limit: 10}]}},
			],
		}).compile();

		guard = module.get<GqlThrottlerGuardType>(GqlThrottlerGuard);
	});

	it('should be defined', () => {
		expect(guard).toBeDefined();
	});
});
