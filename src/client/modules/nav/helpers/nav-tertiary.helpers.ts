/** A saved order with the items it lacks, each after the item it follows by default; the saved items keep their order. */
export function completeNavTertiaryOrder(saved: string[], defaults: string[]): string[] {
	return defaults.reduce((order, item, index) => {
		if (order.includes(item)) return order;
		const position = order.indexOf(defaults[index - 1]) + 1;
		return [...order.slice(0, position), item, ...order.slice(position)];
	}, saved);
}
