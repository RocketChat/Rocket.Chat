import type { IMessage, IRoom, ISubscription } from '@rocket.chat/core-typings';
import { Emitter } from '@rocket.chat/emitter';

import { withDebouncing } from '../../../lib/utils/highOrderFunctions';
import { Messages } from '../../stores';
import { LegacyRoomManager } from '../LegacyRoomManager';
import { RoomHistoryManager } from '../RoomHistoryManager';
import { sdk } from '../SDKClient';
import { getUserId } from '../user';

export class ReadStateManager extends Emitter {
	private rid: IRoom['_id'];

	private firstUnreadRecordId?: IMessage['_id'];

	private subscription?: ISubscription;

	private isAwaitingReload = false;

	private hasReloadStarted = false;

	private hasReloadFailed = false;

	private clearedUntil = 0;

	private clearedIdsAtBoundary = new Set<IMessage['_id']>();

	public constructor(rid: IRoom['_id']) {
		super();
		this.rid = rid;
	}

	public getRid() {
		return this.rid;
	}

	public onUnreadStateChange = (callback: () => void): (() => void) => {
		return this.on('unread-state-change', callback);
	};

	public getFirstUnreadRecordId = () => {
		return this.firstUnreadRecordId;
	};

	public subscribeToMessages() {
		const offRoomCleared = RoomHistoryManager.on('room-cleared', (rid: IRoom['_id']) => {
			if (rid !== this.rid) {
				return;
			}

			this.isAwaitingReload = true;
			this.hasReloadStarted = false;
		});
		const offLoadedMessages = RoomHistoryManager.on('loaded-messages', (rid?: IRoom['_id']) => {
			if (rid !== undefined && rid !== this.rid) {
				return;
			}

			this.isAwaitingReload = false;
			this.hasReloadStarted = false;
			this.hasReloadFailed = false;
			this.updateFirstUnreadRecordId();
		});
		const offRoomState = RoomHistoryManager.subscribeToRoom(this.rid, (state) => {
			if (!this.isAwaitingReload) {
				return;
			}

			if (state.isLoading) {
				this.hasReloadStarted = true;
				return;
			}

			if (this.hasReloadStarted) {
				this.isAwaitingReload = false;
				this.hasReloadStarted = false;
				this.hasReloadFailed = true;
				this.updateFirstUnreadRecordId();
			}
		});
		const offRoomMessages = RoomHistoryManager.subscribeToRoomMessages(this.rid, (msg) => {
			if (msg.u?._id === getUserId()) {
				return;
			}

			if (this.isAwaitingReload) {
				return;
			}

			if (document.hasFocus() && this.firstUnreadRecordId && Messages.state.has(this.firstUnreadRecordId)) {
				return;
			}

			this.updateFirstUnreadRecordId();
		});
		const offStoreMessages = Messages.useStore.subscribe((state) => {
			if (this.isAwaitingReload || RoomHistoryManager.isClosing(this.rid)) {
				return;
			}

			if (this.firstUnreadRecordId && !state.has(this.firstUnreadRecordId)) {
				this.updateFirstUnreadRecordId();
			}
		});

		return () => {
			this.isAwaitingReload = false;
			this.hasReloadStarted = false;
			offRoomCleared?.();
			offLoadedMessages?.();
			offRoomState?.();
			offRoomMessages?.();
			offStoreMessages?.();
		};
	}

	public updateSubscription(subscription?: ISubscription) {
		if (!subscription) {
			return;
		}

		const firstUpdate = !this.subscription;

		if (this.subscription && this.subscription.ls?.getTime() !== subscription.ls?.getTime()) {
			this.clearedUntil = 0;
			this.clearedIdsAtBoundary.clear();
		}

		this.subscription = subscription;
		LegacyRoomManager.setPropertyByRid(this.rid, 'unreadSince', this.subscription.ls);

		const { unread, alert } = this.subscription;
		if (!unread && !alert) {
			return;
		}

		if (this.isAwaitingReload) {
			return;
		}

		if (firstUpdate) {
			this.updateFirstUnreadRecordId();
			return;
		}

		if (document.hasFocus() && this.firstUnreadRecordId && Messages.state.has(this.firstUnreadRecordId)) {
			return;
		}

		this.updateFirstUnreadRecordId();
	}

	private isUnreadCandidate(record: IMessage, rid: IRoom['_id'] | undefined) {
		return record.rid === rid && record.u._id !== getUserId() && (!record.tmid || record.tshow === true);
	}

	private isAfterClearedBoundary(record: IMessage, lsTime: number) {
		const recordTs = record.ts.getTime();
		if (recordTs <= lsTime) {
			return false;
		}

		if (this.clearedUntil <= lsTime) {
			return true;
		}

		return recordTs > this.clearedUntil || (recordTs === this.clearedUntil && !this.clearedIdsAtBoundary.has(record._id));
	}

	private updateFirstUnreadRecordId() {
		if (!this.subscription?.ls) {
			return;
		}

		const lsTime = this.subscription.ls.getTime();

		const firstUnreadRecord = Messages.state.findFirst(
			(record) => this.isUnreadCandidate(record, this.subscription?.rid) && this.isAfterClearedBoundary(record, lsTime),
			(a, b) => a.ts.getTime() - b.ts.getTime(),
		);

		this.setFirstUnreadRecordId(firstUnreadRecord?._id);
	}

	private setFirstUnreadRecordId(firstUnreadRecordId: string | undefined) {
		if (this.firstUnreadRecordId === firstUnreadRecordId) {
			return;
		}

		this.firstUnreadRecordId = firstUnreadRecordId;
		this.emit('unread-state-change', this.firstUnreadRecordId);
	}

	public clearUnreadMark() {
		const latest = Messages.state.findFirst(
			(record) => this.isUnreadCandidate(record, this.rid),
			(a, b) => b.ts.getTime() - a.ts.getTime(),
		);
		const latestTs = latest?.ts.getTime() ?? 0;

		if (latestTs > this.clearedUntil) {
			this.clearedUntil = latestTs;
			this.clearedIdsAtBoundary.clear();
		}

		if (latestTs > 0 && latestTs === this.clearedUntil) {
			for (const record of Messages.state.filter(
				(record) => this.isUnreadCandidate(record, this.rid) && record.ts.getTime() === this.clearedUntil,
			)) {
				this.clearedIdsAtBoundary.add(record._id);
			}
		}

		this.setFirstUnreadRecordId(undefined);
	}

	public handleWindowEvents = (): (() => void) => {
		const handleWindowFocus = () => {
			this.attemptMarkAsRead();
		};

		const handleWindowKeyUp = (event: KeyboardEvent) => {
			if (event.key === 'Escape') {
				this.markAsRead();
				this.updateFirstUnreadRecordId();
			}
		};

		window.addEventListener('focus', handleWindowFocus);
		window.addEventListener('keyup', handleWindowKeyUp);

		return () => {
			window.removeEventListener('focus', handleWindowFocus);
			window.removeEventListener('keyup', handleWindowKeyUp);
		};
	};

	private isUnreadMarkVisible: () => boolean = () => false;

	public setIsUnreadMarkVisibleCallback(callback: () => boolean) {
		this.isUnreadMarkVisible = callback;
	}

	private hasUserReachedLatestMessage: () => boolean = () => false;

	public setHasUserReachedLatestMessageCallback(callback: () => boolean) {
		this.hasUserReachedLatestMessage = callback;
	}

	// This will only mark as read if the unread mark is visible or the user scrolled to the latest message
	public attemptMarkAsRead() {
		const { alert, unread } = this.subscription || {};
		if (!alert && unread === 0) {
			return;
		}

		if (!document.hasFocus()) {
			return;
		}

		if (this.isAwaitingReload || this.hasReloadFailed) {
			return;
		}

		if (this.hasUserReachedLatestMessage()) {
			return this.markAsRead();
		}

		if (this.firstUnreadRecordId && this.isUnreadMarkVisible() === false) {
			return;
		}
		// if there are unloaded unread messages, don't mark as read
		if (RoomHistoryManager.getRoom(this.rid).unreadNotLoaded > 0) {
			return;
		}

		return this.markAsRead();
	}

	public debouncedMarkAsRead = withDebouncing({ wait: 1000 })(() => {
		try {
			return this.markAsRead();
		} catch (e) {
			console.error(e);
		}
	});

	// this will always mark as read.
	public async markAsRead() {
		if (!this.rid || !this.subscription?.rid) {
			return;
		}

		return sdk.rest.post('/v1/subscriptions.read', { rid: this.rid }).then(() => {
			RoomHistoryManager.updateRoom(this.rid, { unreadNotLoaded: 0 });
		});
	}
}
