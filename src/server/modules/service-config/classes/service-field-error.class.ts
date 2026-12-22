/* Native Dependencies */
import type {ServiceFieldName} from '#server/modules/service-config/types/service-config.types';

/** A connection input Orchard rejected before connecting; `fields` names the ones that caused it */
export class ServiceFieldError extends Error {
	public readonly fields: ServiceFieldName[];

	constructor(message: string, fields: ServiceFieldName[]) {
		super(message);
		this.name = 'ServiceFieldError';
		this.fields = fields;
	}
}
