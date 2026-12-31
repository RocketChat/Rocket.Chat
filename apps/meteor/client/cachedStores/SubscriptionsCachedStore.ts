import type { IOmnichannelRoom, IRoom, IRoomWithRetentionPolicy, ISubscription } from '@rocket.chat/core-typings';
import { DEFAULT_SLA_CONFIG, isRoomNativeFederated, LivechatPriorityWeight } from '@rocket.chat/core-typings';
import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';

import { PrivateCachedStore } from '../lib/cachedStores/CachedStore';
import { subscriptionRemovals } from '../lib/e2eeSearch/subscriptionRemovals';
import { sdk } from '../lib/SDKClient';
import { Rooms, Subscriptions } from '../stores';

const mapRoomFields = (room: IRoom | undefined) => ({
	encrypted: room === undefined ? undefined : !!room.encrypted,
	description: room?.description,
	cl: room?.cl,
	topic: room?.topic,
	announcement: room?.announcement,
	broadcast: room?.broadcast || undefined,
	archived: room?.archived,
	avatarETag: room?.avatarETag,
	retention: (room as IRoomWithRetentionPolicy | undefined)?.retention,
	lastMessage: room?.lastMessage,
	teamId: room?.teamId,
	teamMain: room?.teamMain,
	uids: room?.uids,
	usernames: room?.usernames,
	usersCount: room?.usersCount ?? 0,
});

const mapOmnichannelAndFederationRoomFields = (room: IRoom | undefined, subscription: ISubscription) => ({
	v: (room as IOmnichannelRoom | undefined)?.v,
	transcriptRequest: (room as IOmnichannelRoom | undefined)?.transcriptRequest,
	servedBy: (room as IOmnichannelRoom | undefined)?.servedBy,
	onHold: (room as IOmnichannelRoom | undefined)?.onHold,
	tags: (room as IOmnichannelRoom | undefined)?.tags,
	closedAt: (room as IOmnichannelRoom | undefined)?.closedAt,
	metrics: (room as IOmnichannelRoom | undefined)?.metrics,
	muted: room?.muted,
	waitingResponse: (room as IOmnichannelRoom | undefined)?.waitingResponse,
	responseBy: (room as IOmnichannelRoom | undefined)?.responseBy,
	priorityId: (room as IOmnichannelRoom | undefined)?.priorityId,
	slaId: (room as IOmnichannelRoom | undefined)?.slaId,
	priorityWeight: (room as IOmnichannelRoom | undefined)?.priorityWeight || LivechatPriorityWeight.NOT_SPECIFIED,
	estimatedWaitingTimeQueue:
		(room as IOmnichannelRoom | undefined)?.estimatedWaitingTimeQueue || DEFAULT_SLA_CONFIG.ESTIMATED_WAITING_TIME_QUEUE,
	livechatData: (room as IOmnichannelRoom | undefined)?.livechatData,
	departmentId: (room as IOmnichannelRoom | undefined)?.departmentId,
	ts: room?.ts ?? subscription.ts,
	source: (room as IOmnichannelRoom | undefined)?.source,
	queuedAt: (room as IOmnichannelRoom | undefined)?.queuedAt,
	federated: room?.federated,
	xmppFederation: room?.xmppFederation,
});

export const toValidDate = (value?: Date | string | number): Date | undefined => {
	if (value === undefined || value === null || value === '') {
		return undefined;
	}
	const date = value instanceof Date ? value : new Date(value);
	return Number.isNaN(date.getTime()) ? undefined : date;
};

class SubscriptionsCachedStore extends PrivateCachedStore<SubscriptionWithRoom, ISubscription> {
	constructor() {
		super({
			name: 'subscriptions',
			eventType: 'notify-user',
			store: Subscriptions.useStore,
		});
	}

	protected override mapRecord(subscription: ISubscription): SubscriptionWithRoom {
		const room = Rooms.useStore.getState().find((r) => r._id === subscription.rid);

		const lastRoomUpdate = toValidDate(room?.lm) ?? toValidDate(subscription.ts) ?? toValidDate(room?.ts);
		const lastRead = toValidDate(subscription.lr);

		return {
			...subscription,
			...(() => {
				const { name } = subscription;
				const fname = subscription.fname || name;
				return {
					lowerCaseName: String(!subscription.prid ? name : fname).toLowerCase(),
					lowerCaseFName: String(fname).toLowerCase(),
				};
			})(),
			...mapRoomFields(room),
			...mapOmnichannelAndFederationRoomFields(room, subscription),

			...(room &&
				isRoomNativeFederated(room) && {
					federation: room.federation,
				}),

			lm: lastRead ? new Date(Math.max(lastRead.getTime(), lastRoomUpdate?.getTime() ?? 0)) : lastRoomUpdate,
		};
	}

	// Publishes the rooms of the subscriptions that a sync removed.
	protected override handleSyncEvent(action: 'removed' | 'changed', record: SubscriptionWithRoom): void {
		if (action === 'removed' && record.rid) subscriptionRemovals.emit('removed', { rid: record.rid });
	}

	// One request for all rooms: the server limits each route to a few calls per minute, and a user can have many drafts.
	protected override async restoreOmittedDrafts(records: SubscriptionWithRoom[]): Promise<void> {
		if (records.length === 0) return;
		try {
			const { update } = await sdk.rest.get('/v1/subscriptions.get', {});
			const byId = new Map(update.map((subscription) => [subscription._id, subscription]));
			for (const { _id } of records) {
				const subscription = byId.get(_id);
				if (!subscription) continue;
				this.restoreDraft(_id, {
					...(subscription.draft !== undefined && { draft: subscription.draft }),
					...(subscription.threadDrafts !== undefined && { threadDrafts: subscription.threadDrafts }),
				});
			}
		} catch (error) {
			console.error(`CachedCollection ${this.name}: could not restore the drafts of ${records.length} rooms`, error);
		}
	}

	async upsertSubscription(record: ISubscription): Promise<void> {
		return this.handleRecordEvent('changed', record);
	}

	protected override deserializeFromCache(record: unknown) {
		const deserialized = super.deserializeFromCache(record);

		if (deserialized?.lastMessage?._updatedAt) {
			deserialized.lastMessage._updatedAt = new Date(deserialized.lastMessage._updatedAt);
		}

		if (!deserialized) {
			return deserialized;
		}

		if (Rooms.useStore.getState().has(deserialized.rid)) {
			return this.mapRecord(deserialized);
		}

		const normalizedLm = toValidDate(deserialized.lm);
		const normalizedLr = toValidDate(deserialized.lr);
		const normalizedTs = toValidDate(deserialized.ts);
		return {
			...deserialized,
			...(deserialized.lm !== undefined && { lm: normalizedLm }),
			...(deserialized.lr !== undefined && { lr: normalizedLr }),
			...(deserialized.ts !== undefined && { ts: normalizedTs }),
		};
	}
}

const instance = new SubscriptionsCachedStore();

export { instance as SubscriptionsCachedStore };
