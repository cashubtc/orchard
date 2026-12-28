/* Core Dependencies */
import {Injectable, type CallHandler, type ExecutionContext, type NestInterceptor} from '@nestjs/common';
import {Reflector} from '@nestjs/core';

/* Vendor Dependencies */
import {Observable, tap} from 'rxjs';

/* Application Dependencies */
import {EventLogDetailStatus, EventLogEntityType, EventLogSection, EventLogStatus} from '#server/modules/event/event.enums';
import {eventTimestamp, extractEventContext} from '#server/modules/event/event.helpers';
import type {EventLogContext} from '#server/modules/event/event.interfaces';
import {EventLogService} from '#server/modules/event/event.service';
import type {ServiceConnectionChange} from '#server/modules/service-config/types/service-connection.types';

/* Local Dependencies */
import type {OrchardServiceConnection, OrchardServiceConnectionUpdate} from './service-config.model.js';

@Injectable()
export class ServiceConfigInterceptor implements NestInterceptor {
	constructor(
		private reflector: Reflector,
		private eventLogService: EventLogService,
	) {}

	/** Log an update that stored something; one turned down or already in place changed nothing */
	intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
		const event_context = extractEventContext(context, this.reflector);
		if (!event_context) return next.handle();
		return next
			.handle()
			.pipe(tap(({changes}: OrchardServiceConnectionUpdate | OrchardServiceConnection) => this.logUpdate(event_context, changes)));
	}

	/** One entry per update, its already masked changes as details */
	private logUpdate({metadata, args, actor_id, actor_type}: EventLogContext, changes: ServiceConnectionChange[]): void {
		this.eventLogService.logEvent({
			actor_type,
			actor_id,
			timestamp: eventTimestamp(),
			section: EventLogSection.SETTINGS,
			section_id: null,
			entity_type: EventLogEntityType.SETTING,
			entity_id: args.service,
			type: metadata.type,
			status: EventLogStatus.SUCCESS,
			details: changes.map(({key, old_value, new_value}) => ({
				field: key,
				old_value,
				new_value,
				status: EventLogDetailStatus.SUCCESS,
			})),
		});
	}
}
