import type { CalendarBatchOptions, CalendarBatchResult, ICalendarService } from '@rocket.chat/core-services';
import { Presence, ServiceClassInternal, api } from '@rocket.chat/core-services';
import type { CalendarEventSource, IUser, ICalendarEvent } from '@rocket.chat/core-typings';
import { UserStatus } from '@rocket.chat/core-typings';
import { cronJobs } from '@rocket.chat/cron';
import { License } from '@rocket.chat/license';
import { Logger } from '@rocket.chat/logger';
import type { ImportedCalendarEvent, InsertionModel } from '@rocket.chat/model-typings';
import { CalendarEvent, Users } from '@rocket.chat/models';
import type { UpdateResult, DeleteResult } from 'mongodb';

import { i18n } from '../../lib/i18n';
import { getUserPreference } from '../../lib/utils/lib/getUserPreference';
import { settings } from '../../settings';
import { getShiftedTime } from './utils/getShiftedTime';

const logger = new Logger('Calendar');

const defaultMinutesForNotifications = 5;

export class CalendarService extends ServiceClassInternal implements ICalendarService {
	protected name = 'calendar';

	public async create(
		data: Omit<InsertionModel<ICalendarEvent>, 'reminderTime' | 'notificationSent' | 'source' | 'seriesMasterId'>,
	): Promise<ICalendarEvent['_id']> {
		const { uid, startTime, endTime, subject, description, reminderMinutesBeforeStart, meetingUrl, busy } = data;
		const minutes = reminderMinutesBeforeStart ?? defaultMinutesForNotifications;
		const reminderTime = minutes ? getShiftedTime(startTime, -minutes) : undefined;

		const insertData: InsertionModel<ICalendarEvent> = {
			uid,
			startTime,
			...(endTime && { endTime }),
			subject,
			description,
			meetingUrl,
			reminderMinutesBeforeStart: minutes,
			reminderTime,
			notificationSent: false,
			...(busy !== undefined && { busy }),
		};

		const insertResult = await CalendarEvent.insertOne(insertData);
		await this.setupNextNotification();
		if (busy !== false) {
			await this.setupNextStatusChange();
			await this.reconcileInProgressEvent(insertResult.insertedId);
		}

		return insertResult.insertedId;
	}

	public async import(
		data: Omit<InsertionModel<ICalendarEvent>, 'notificationSent' | 'source' | 'seriesMasterId'>,
	): Promise<ICalendarEvent['_id']> {
		const { externalId } = data;
		if (!externalId) {
			return this.create(data);
		}

		const { uid, startTime, endTime, subject, description, reminderMinutesBeforeStart, busy } = data;
		const meetingUrl = data.meetingUrl ? data.meetingUrl : await this.parseDescriptionForMeetingUrl(description);
		const reminderTime = reminderMinutesBeforeStart ? getShiftedTime(startTime, -reminderMinutesBeforeStart) : undefined;

		const updateData: Omit<InsertionModel<ICalendarEvent>, 'uid' | 'notificationSent'> = {
			startTime,
			...(endTime && { endTime }),
			subject,
			description,
			meetingUrl,
			reminderMinutesBeforeStart,
			reminderTime,
			externalId,
			...(busy !== undefined && { busy }),
		};

		const event = await this.findImportedEvent(externalId, uid);

		if (!event) {
			const insertResult = await CalendarEvent.insertOne({
				uid,
				notificationSent: false,
				...updateData,
			});

			await this.setupNextNotification();
			if (busy !== false) {
				await this.setupNextStatusChange();
				await this.reconcileInProgressEvent(insertResult.insertedId);
			}

			return insertResult.insertedId;
		}

		const now = new Date();
		const wasInProgress = this.isBusyAndInProgress(event, now);
		const updateResult = await CalendarEvent.updateEvent(event._id, updateData);
		if (updateResult.modifiedCount > 0) {
			await this.setupNextNotification();
			if (wasInProgress) {
				await this.setupNextStatusChange();
				// the event may have moved out of progress or been marked free: recompute from what is still active
				await this.syncBusyPresence(uid);
			} else if (busy !== false) {
				await this.setupNextStatusChange();
				await this.reconcileInProgressEvent(event._id);
			}
		}

		return event._id;
	}

	public async get(eventId: ICalendarEvent['_id']): Promise<ICalendarEvent | null> {
		return CalendarEvent.findOne({ _id: eventId });
	}

	public async list(uid: IUser['_id'], date: Date, options?: { excludeOutlook?: boolean }): Promise<ICalendarEvent[]> {
		const user = await Users.findOneById<Pick<IUser, 'utcOffset'>>(uid, { projection: { utcOffset: 1 } });

		return CalendarEvent.findByUserIdAndDate(uid, date, { ...options, utcOffset: user?.utcOffset }).toArray();
	}

	public async update(
		eventId: ICalendarEvent['_id'],
		data: Omit<Partial<ICalendarEvent>, 'source' | 'seriesMasterId'>,
	): Promise<UpdateResult | null> {
		const event = await this.get(eventId);
		if (!event) {
			return null;
		}

		const { startTime, endTime, subject, description, reminderMinutesBeforeStart, busy } = data;

		const meetingUrl = await this.getMeetingUrl(data);
		const reminderTime = reminderMinutesBeforeStart && startTime ? getShiftedTime(startTime, -reminderMinutesBeforeStart) : undefined;

		const updateData: Partial<ICalendarEvent> = {
			startTime,
			...(endTime && { endTime }),
			subject,
			description,
			meetingUrl,
			reminderMinutesBeforeStart,
			reminderTime,
			...(busy !== undefined && { busy }),
		};

		const now = new Date();
		const wasInProgress = this.isBusyAndInProgress(event, now);
		const updateResult = await CalendarEvent.updateEvent(eventId, updateData);

		if (updateResult.modifiedCount > 0) {
			await this.setupNextNotification();

			if (wasInProgress) {
				await this.setupNextStatusChange();
				// the event may have moved out of progress or been marked free: recompute from what is still active
				await this.syncBusyPresence(event.uid);
			} else if (startTime || endTime) {
				const isBusy = busy !== undefined ? busy : event.busy !== false;
				if (isBusy) {
					await this.setupNextStatusChange();
					await this.reconcileInProgressEvent(eventId);
				}
			}
		}

		return updateResult;
	}

	public async delete(eventId: ICalendarEvent['_id']): Promise<DeleteResult> {
		const event = await this.get(eventId);
		const now = new Date();
		const wasInProgress = Boolean(event && this.isBusyAndInProgress(event, now));

		const result = await CalendarEvent.deleteOne({
			_id: eventId,
		});

		if (result.deletedCount > 0) {
			await this.setupNextStatusChange();

			// deleting an in-progress busy event: recompute the claim from the events still active
			if (event && wasInProgress) {
				await this.syncBusyPresence(event.uid, { excludeEventId: eventId, now });
			}
		}

		return result;
	}

	public async importMany(
		events: Omit<InsertionModel<ICalendarEvent>, 'notificationSent'>[],
		options?: CalendarBatchOptions,
	): Promise<CalendarBatchResult> {
		const prepared: ImportedCalendarEvent[] = [];
		const byUid = new Map<IUser['_id'], string[]>();
		let skipped = 0;

		for (const data of events) {
			const {
				uid,
				externalId,
				source,
				meetingUrl,
				seriesMasterId,
				startTime,
				endTime,
				subject,
				description,
				reminderMinutesBeforeStart,
				busy,
			} = data;

			if (!externalId) {
				skipped++;
				continue;
			}

			const reminderTime =
				reminderMinutesBeforeStart !== undefined && reminderMinutesBeforeStart >= 0
					? getShiftedTime(startTime, -reminderMinutesBeforeStart)
					: undefined;

			prepared.push({
				uid,
				externalId,
				source,
				seriesMasterId,
				startTime,
				endTime,
				subject,
				description,
				meetingUrl,
				reminderMinutesBeforeStart,
				reminderTime,
				busy,
			});

			const seen = byUid.get(uid);
			if (seen) {
				seen.push(externalId);
			} else {
				byUid.set(uid, [externalId]);
			}
		}

		const { upsertedCount, modifiedCount } = await CalendarEvent.bulkUpsertImported(prepared);

		let reopened = 0;
		for (const [uid, externalIds] of byUid) {
			reopened += (await CalendarEvent.reopenNotifications(uid, externalIds)).modifiedCount;
		}

		const result: CalendarBatchResult = {
			changed: upsertedCount + modifiedCount + reopened > 0,
			upserted: upsertedCount,
			modified: modifiedCount + reopened,
			deleted: 0,
			skipped,
		};

		if (!options?.deferSideEffects && result.changed) {
			await this.applyBatchSideEffects([...byUid.keys()]);
		}

		return result;
	}

	public async deleteImported(
		uid: IUser['_id'],
		externalIds: string[],
		notBefore: Date,
		options?: CalendarBatchOptions,
	): Promise<CalendarBatchResult> {
		if (!externalIds.length) {
			return { changed: false, upserted: 0, modified: 0, deleted: 0, skipped: 0 };
		}

		const { deletedCount } = await CalendarEvent.deleteUnfinishedByExternalIdsAndUserId(uid, externalIds, notBefore);

		return this.finishDeletion(uid, deletedCount, options);
	}

	public async pruneImportedWindow(
		uid: IUser['_id'],
		timeWindow: { start: Date; end: Date },
		keepExternalIds: string[],
		options?: CalendarBatchOptions,
	): Promise<CalendarBatchResult> {
		const { deletedCount } = await CalendarEvent.deleteImportedOutsideSet(uid, timeWindow.start, timeWindow.end, keepExternalIds);

		return this.finishDeletion(uid, deletedCount, options);
	}

	public async pruneImportedSeries(
		uid: IUser['_id'],
		timeWindow: { start: Date; end: Date },
		seriesMasterIds: string[],
		keepExternalIds: string[],
		options?: CalendarBatchOptions,
	): Promise<CalendarBatchResult> {
		if (!seriesMasterIds.length) {
			return { changed: false, upserted: 0, modified: 0, deleted: 0, skipped: 0 };
		}

		const { deletedCount } = await CalendarEvent.deleteSeriesOutsideSet(
			uid,
			timeWindow.start,
			timeWindow.end,
			seriesMasterIds,
			keepExternalIds,
		);

		return this.finishDeletion(uid, deletedCount, options);
	}

	public async discardUpcomingImportedBySource(source: CalendarEventSource, refreshPresenceFor: IUser['_id'][]): Promise<number> {
		const { deletedCount } = await CalendarEvent.deleteImportedBySourceStartingAfter(source, new Date());

		if (deletedCount) {
			await this.applyBatchSideEffects(refreshPresenceFor);
		}

		return deletedCount;
	}

	public async refreshBusyPresence(uid: IUser['_id']): Promise<void> {
		return this.syncBusyPresence(uid, { now: new Date() });
	}

	private async finishDeletion(uid: IUser['_id'], deletedCount: number, options?: CalendarBatchOptions): Promise<CalendarBatchResult> {
		if (deletedCount > 0 && !options?.deferSideEffects) {
			await this.applyBatchSideEffects([uid]);
		}

		return { changed: deletedCount > 0, upserted: 0, modified: 0, deleted: deletedCount, skipped: 0 };
	}

	private async applyBatchSideEffects(uids: IUser['_id'][]): Promise<void> {
		await this.setupNextNotification();
		await this.setupNextStatusChange();

		for (const uid of uids) {
			try {
				await this.refreshBusyPresence(uid);
			} catch (err) {
				logger.error({ msg: 'Could not refresh the calendar busy presence', uid, err });
			}
		}
	}

	public async setupNextNotification(): Promise<void> {
		return this.doSetupNextNotification(false);
	}

	public async setupNextStatusChange(): Promise<void> {
		return this.doSetupNextStatusChange();
	}

	private async getMeetingUrl(eventData: Partial<ICalendarEvent>): Promise<string | undefined> {
		if (eventData.meetingUrl !== undefined) {
			return eventData.meetingUrl || undefined;
		}

		if (eventData.description !== undefined) {
			return this.parseDescriptionForMeetingUrl(eventData.description);
		}

		return undefined;
	}

	private async doSetupNextNotification(isRecursive: boolean): Promise<void> {
		const date = await CalendarEvent.findNextNotificationDate();
		if (!date) {
			if (await cronJobs.has('calendar-reminders')) {
				await cronJobs.remove('calendar-reminders');
			}
			return;
		}

		date.setSeconds(0);
		if (!isRecursive && date.valueOf() < Date.now()) {
			return this.sendCurrentNotifications(date);
		}

		await cronJobs.addAtTimestamp('calendar-reminders', date, async () => this.sendCurrentNotifications(date));
	}

	private async doSetupNextStatusChange(): Promise<void> {
		// Schedules only event starts; event end is handled by the presence engine's expiration cron.

		const schedulerJobId = 'calendar-status-scheduler';

		const busyStatusEnabled = settings.get<boolean>('Calendar_BusyStatus_Enabled');
		if (!busyStatusEnabled) {
			if (await cronJobs.has(schedulerJobId)) {
				await cronJobs.remove(schedulerJobId);
			}
			return;
		}

		// Look up the replacement before cancelling the shared job: if the lookup fails, the
		// existing job still fires for other users' upcoming meetings.
		const nextStartEvent = await CalendarEvent.findNextFutureEvent(new Date());

		if (await cronJobs.has(schedulerJobId)) {
			await cronJobs.remove(schedulerJobId);
		}

		if (!nextStartEvent) {
			return;
		}

		await cronJobs.addAtTimestamp(schedulerJobId, nextStartEvent.startTime, async () => this.processStatusChangesAtTime());
	}

	private async processStatusChangesAtTime(): Promise<void> {
		const processTime = new Date();

		try {
			const eventsStartingNow = await CalendarEvent.findEventsStartingNow({ now: processTime, offset: 5000 }).toArray();
			for (const event of eventsStartingNow) {
				await this.processEventStart(event);
			}
		} catch (err) {
			logger.error({ msg: 'Failed to process calendar status changes', err });
		}

		await this.doSetupNextStatusChange();
	}

	private async processEventStart(event: Pick<ICalendarEvent, '_id' | 'uid' | 'endTime'>): Promise<void> {
		// no endTime → no expiry to set, so the claim could never auto-clear
		if (!event.endTime) {
			return;
		}

		await this.syncBusyPresence(event.uid, { excludeEventId: event._id, seedEndTime: event.endTime });
	}

	// The start scheduler only fires at start times, so it misses an event imported already in progress.
	private async reconcileInProgressEvent(eventId: ICalendarEvent['_id']): Promise<void> {
		const event = await CalendarEvent.findOne({ _id: eventId });
		if (!event?.endTime || event.busy === false) {
			return;
		}

		const now = new Date();
		if (event.startTime > now || event.endTime <= now) {
			return;
		}

		await this.syncBusyPresence(event.uid, { excludeEventId: event._id, seedEndTime: event.endTime, now });
	}

	private isBusyAndInProgress(event: Pick<ICalendarEvent, 'startTime' | 'endTime' | 'busy'>, now: Date): boolean {
		return event.busy !== false && event.startTime <= now && (!event.endTime || event.endTime > now);
	}

	// Derives "busy until the latest active meeting ends" from the events in progress now and applies
	// it as one calendar claim. `excludeEventId`/`seedEndTime` re-add the triggering event's own end.
	private async syncBusyPresence(
		uid: IUser['_id'],
		{ excludeEventId, seedEndTime, now = new Date() }: { excludeEventId?: ICalendarEvent['_id']; seedEndTime?: Date; now?: Date } = {},
	): Promise<void> {
		if (!settings.get<boolean>('Calendar_BusyStatus_Enabled')) {
			return;
		}

		// Capture the calendar claim this recomputation is based on, so ending it below cannot
		// clear a newer claim another meeting established while we were querying.
		const user = await Users.findOneById<Pick<IUser, '_id' | 'language' | 'statusId' | 'statusExpiresAt' | 'previousState'>>(uid, {
			projection: { language: 1, statusId: 1, statusExpiresAt: 1, previousState: 1 },
		});
		const expectedClaimExpiresAt =
			user?.statusId === this.name
				? (user.statusExpiresAt ?? null)
				: user?.previousState?.statusId === this.name
					? (user.previousState.statusExpiresAt ?? null)
					: null;
		const endClaim = () => Presence.endActiveState(uid, this.name, expectedClaimExpiresAt);

		const overlappingEvents = await CalendarEvent.findOverlappingEvents(excludeEventId ?? '', uid, now, now, {
			projection: { endTime: 1 },
		}).toArray();
		const endTimes = [...(seedEndTime ? [seedEndTime] : []), ...overlappingEvents.map((event) => event.endTime)].filter(
			(date): date is Date => Boolean(date),
		);

		// No busy event left → end the calendar claim (no-op if a higher-priority status took over).
		if (endTimes.length === 0) {
			await endClaim();
			return;
		}

		const statusExpiresAt = endTimes.reduce((latest, date) => (date > latest ? date : latest));
		const lng = user?.language || settings.get<string>('Language') || 'en';

		// The remaining events may have ended while recalculating; an expired claim would be rejected.
		if (statusExpiresAt <= new Date()) {
			await endClaim();
			return;
		}
		try {
			await Presence.setActiveState(uid, {
				statusDefault: UserStatus.BUSY,
				statusText: i18n.t('Presence_status_outlook_in_a_meeting', { lng }),
				statusSource: 'external',
				statusExpiresAt,
				statusId: this.name,
			});
		} catch (err) {
			// The remaining events may also end between the guard above and the presence
			// validation; that rejection means the claim should end, not fail the write.
			if (statusExpiresAt > new Date()) {
				throw err;
			}
			await endClaim();
		}
	}

	private async sendCurrentNotifications(date: Date): Promise<void> {
		const events = await CalendarEvent.findEventsToNotify(date, 1).toArray();
		for (const event of events) {
			await this.sendEventNotification(event);
			await CalendarEvent.flagNotificationSent(event._id);
		}

		await this.doSetupNextNotification(true);
	}

	private async sendEventNotification(event: ICalendarEvent): Promise<void> {
		if (!(await getUserPreference(event.uid, 'notifyCalendarEvents'))) {
			return;
		}

		if (event.source === 'outlook' && !License.hasModule('outlook-calendar')) {
			return;
		}

		return api.broadcast('notify.calendar', event.uid, {
			title: event.subject,
			text: event.startTime.toLocaleTimeString(undefined, { hour: 'numeric', minute: 'numeric', dayPeriod: 'narrow' }),
			payload: {
				_id: event._id,
				startTimeUtc: event.startTime.toISOString(),
			},
		});
	}

	private async findImportedEvent(
		externalId: Required<ICalendarEvent>['externalId'],
		uid: ICalendarEvent['uid'],
	): Promise<ICalendarEvent | null> {
		return CalendarEvent.findOneByExternalIdAndUserId(externalId, uid);
	}

	private async parseDescriptionForMeetingUrl(description: string): Promise<string | undefined> {
		if (!description) {
			return;
		}

		const defaultPattern = '(?:[?&]callUrl=([^\n&<]+))|(?:(?:%3F)|(?:%26))callUrl(?:%3D)((?:(?:[^\n&<](?!%26)))+[^\n&<]?)';
		const pattern = (settings.get<string>('Calendar_MeetingUrl_Regex') || defaultPattern).trim();

		if (!pattern) {
			return;
		}

		const regex: RegExp | undefined = (() => {
			try {
				return new RegExp(pattern, 'im');
			} catch {
				logger.error('Failed to parse regular expression for meeting url.');
			}
		})();

		if (!regex) {
			return;
		}

		const results = description.match(regex);
		if (!results) {
			return;
		}

		const [, ...urls] = results;
		for (const encodedUrl of urls) {
			if (!encodedUrl) {
				continue;
			}

			let url = encodedUrl;
			while (!url.includes('://')) {
				const decodedUrl = decodeURIComponent(url);
				if (decodedUrl === url) {
					break;
				}

				url = decodedUrl;
			}

			if (url.includes('://')) {
				return url;
			}
		}

		return undefined;
	}
}
