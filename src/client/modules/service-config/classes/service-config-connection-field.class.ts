/* Shared Dependencies */
import {OrchardServiceConnectionField} from '@shared/generated.types';

export class ServiceConfigConnectionField implements OrchardServiceConnectionField {
	public name: string;
	public value: string | null;
	public hidden: boolean;
	public variable: string | null;

	constructor(oscf: OrchardServiceConnectionField) {
		this.name = oscf.name;
		this.value = oscf.value ?? null;
		this.hidden = oscf.hidden;
		this.variable = oscf.variable ?? null;
	}
}
