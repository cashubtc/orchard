/* Local Dependencies */
import {completeNavTertiaryOrder} from './nav-tertiary.helpers';

describe('completeNavTertiaryOrder', () => {
	const defaults = ['a', 'b', 'c', 'd'];

	it('adds missing items after the item they follow by default', () => {
		expect(completeNavTertiaryOrder(['a', 'd'], defaults)).toEqual(['a', 'b', 'c', 'd']);
		expect(completeNavTertiaryOrder(['d', 'a'], defaults)).toEqual(['d', 'a', 'b', 'c']);
	});

	it('puts a missing first item first', () => {
		expect(completeNavTertiaryOrder(['d', 'b'], defaults)).toEqual(['a', 'd', 'b', 'c']);
	});

	it('keeps a complete order as saved', () => {
		expect(completeNavTertiaryOrder(['d', 'b', 'a', 'c'], defaults)).toEqual(['d', 'b', 'a', 'c']);
	});
});
