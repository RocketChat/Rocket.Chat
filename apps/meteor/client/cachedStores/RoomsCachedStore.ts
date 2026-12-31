import type { IOmnichannelRoom, IRoom, IRoomWithRetentionPolicy } from '@rocket.chat/core-typings';
import { DEFAULT_SLA_CONFIG, isRoomNativeFederated, LivechatPriorityWeight } from '@rocket.chat/core-typings';
import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';

import { PrivateCachedStore } from '../lib/cachedStores/CachedStore';
import { Rooms, Subscriptions } from '../stores';
import { SubscriptionsCachedStore, toValidDate } from './SubscriptionsCachedStore';

class RoomsCachedStore extends PrivateCachedStore<IRoom> {
	constructor() {
		super({
			name: 'rooms',
			eventType: 'notify-user',
			store: Rooms.useStore,
		});
	}

	private merge(room: IRoom, sub: SubscriptionWithRoom): SubscriptionWithRoom {
		const subLm = toValidDate(sub.lm);
		const roomLm = toValidDate(room.lm);

		return {
			...sub,
			encrypted: !!room.encrypted,
			description: room.description,
			cl: room.cl,
			topic: room.topic,
			announcement: room.announcement,
			broadcast: room.broadcast || undefined,
			archived: room.archived,
			avatarETag: room.avatarETag,
			retention: (room as IRoomWithRetentionPolicy | undefined)?.retention,
			uids: room.uids,
			usernames: room.usernames,
			usersCount: room.usersCount,
			lastMessage: room.lastMessage,
			teamId: room.teamId,
			teamMain: room.teamMain,
			v: (room as IOmnichannelRoom | undefined)?.v,
			transcriptRequest: (room as IOmnichannelRoom | undefined)?.transcriptRequest,
			servedBy: (room as IOmnichannelRoom | undefined)?.servedBy,
			onHold: (room as IOmnichannelRoom | undefined)?.onHold,
			tags: (room as IOmnichannelRoom | undefined)?.tags,
			closedAt: (room as IOmnichannelRoom | undefined)?.closedAt,
			metrics: (room as IOmnichannelRoom | undefined)?.metrics,
			muted: room.muted,
			waitingResponse: (room as IOmnichannelRoom | undefined)?.waitingResponse,
			responseBy: (room as IOmnichannelRoom | undefined)?.responseBy,
			priorityId: (room as IOmnichannelRoom | undefined)?.priorityId,
			priorityWeight: (room as IOmnichannelRoom | undefined)?.priorityWeight || LivechatPriorityWeight.NOT_SPECIFIED,
			estimatedWaitingTimeQueue:
				(room as IOmnichannelRoom | undefined)?.estimatedWaitingTimeQueue || DEFAULT_SLA_CONFIG.ESTIMATED_WAITING_TIME_QUEUE,
			slaId: (room as IOmnichannelRoom | undefined)?.slaId,
			livechatData: (room as IOmnichannelRoom | undefined)?.livechatData,
			departmentId: (room as IOmnichannelRoom | undefined)?.departmentId,
			ts: room.ts ?? sub.ts,
			source: (room as IOmnichannelRoom | undefined)?.source,
			queuedAt: (room as IOmnichannelRoom | undefined)?.queuedAt,
			federated: room.federated,
			xmppFederation: room.xmppFederation,
			abacAttributes: room.abacAttributes,
			...(isRoomNativeFederated(room) && {
				federation: room.federation,
			}),
			...(() => {
				const name = room.name || sub.name;
				const fname = room.fname || sub.fname || name;
				return {
					lowerCaseName: String(!room.prid ? name : fname).toLowerCase(),
					lowerCaseFName: String(fname).toLowerCase(),
				};
			})(),
			lm: (subLm?.getTime() ?? -1) < (roomLm?.getTime() ?? -1) ? roomLm : subLm,
		};
	}

	protected override handleLoadedFromServer(rooms: IRoom[]): void {
		const indexedSubscriptions = Subscriptions.useStore.getState().indexBy('rid');

		const subscriptionsWithRoom = rooms.flatMap((room) => {
			const sub = indexedSubscriptions.get(room._id);

			if (!sub) return [];

			this.rewriteWhenEncryptionLearned(room, sub);
			return this.merge(room, sub);
		});

		Subscriptions.useStore.getState().storeMany(subscriptionsWithRoom);
	}

	// A room that turns encrypted after its subscription was saved as plain left the draft on the disk.
	private rewriteWhenEncryptionLearned(room: IRoom, sub: SubscriptionWithRoom) {
		if (room.encrypted && sub.encrypted === false) SubscriptionsCachedStore.scheduleSave();
	}

	private mergeIntoSubscriptions(room: IRoom) {
		Subscriptions.useStore.getState().update(
			(record) => record.rid === room._id,
			(sub) => {
				this.rewriteWhenEncryptionLearned(room, sub);
				return this.merge(room, sub);
			},
		);
	}

	protected override async handleRecordEvent(action: 'removed' | 'changed', room: IRoom) {
		await super.handleRecordEvent(action, room);

		if (action === 'removed') return;

		this.mergeIntoSubscriptions(room);
	}

	protected override handleSyncEvent(action: 'removed' | 'changed', room: IRoom): void {
		if (action === 'removed') return;

		this.mergeIntoSubscriptions(room);
	}

	protected override deserializeFromCache(record: unknown) {
		const deserialized = super.deserializeFromCache(record);

		if (deserialized?.lastMessage?._updatedAt) {
			deserialized.lastMessage._updatedAt = new Date(deserialized.lastMessage._updatedAt);
		}

		if (deserialized && deserialized.lm !== undefined) {
			deserialized.lm = toValidDate(deserialized.lm);
		}

		return deserialized;
	}
}

const instance = new RoomsCachedStore();

export { instance as RoomsCachedStore };
