import type { IMessage, IRoom } from '@rocket.chat/core-typings';
import { Emitter } from '@rocket.chat/emitter';

import type { E2ERecords, E2ESubscription } from './dependencies';

/** Rooms and subscriptions for a client without a store of its own, which pushes them here as they change. */
export class E2EMemoryRecords implements E2ERecords {
	private readonly rooms = new Map<IRoom['_id'], IRoom>();

	private readonly subscriptions = new Map<IRoom['_id'], E2ESubscription>();

	private readonly changes = new Emitter<{ rooms: void; subscriptions: void }>();

	setRooms(...rooms: IRoom[]): void {
		rooms.forEach((room) => this.rooms.set(room._id, room));
		this.changes.emit('rooms');
		this.changes.emit('subscriptions');
	}

	setSubscriptions(...subscriptions: E2ESubscription[]): void {
		subscriptions.forEach((subscription) => this.subscriptions.set(subscription.rid, subscription));
		this.changes.emit('subscriptions');
	}

	/** Forgets a room that the user left. */
	remove(rid: IRoom['_id']): void {
		this.rooms.delete(rid);
		this.subscriptions.delete(rid);
		this.changes.emit('rooms');
		this.changes.emit('subscriptions');
	}

	clear(): void {
		this.rooms.clear();
		this.subscriptions.clear();
		this.changes.emit('rooms');
		this.changes.emit('subscriptions');
	}

	getRoom(rid: IRoom['_id']): IRoom | undefined {
		return this.rooms.get(rid);
	}

	filterRooms(predicate: (room: IRoom) => boolean): IRoom[] {
		return [...this.rooms.values()].filter(predicate);
	}

	onRoomsChange(callback: () => void): () => void {
		return this.changes.on('rooms', callback);
	}

	getSubscription(rid: IRoom['_id']): E2ESubscription | undefined {
		return this.subscriptions.get(rid);
	}

	filterSubscriptions(predicate: (subscription: E2ESubscription) => boolean): E2ESubscription[] {
		return [...this.subscriptions.values()].filter(predicate);
	}

	/** Also runs when a room changes, since its key does too. */
	onSubscriptionsChange(callback: () => void): () => void {
		return this.changes.on('subscriptions', callback);
	}

	updateLastMessage(rid: IRoom['_id'], update: (current: IMessage) => IMessage): void {
		const subscription = this.subscriptions.get(rid);
		if (!subscription?.lastMessage) {
			return;
		}
		const lastMessage = update(subscription.lastMessage);
		if (lastMessage !== subscription.lastMessage) {
			this.setSubscriptions({ ...subscription, lastMessage });
		}
	}

	/** No messages are held here: the client decrypts its own again on `E2E_ROOM_READY`. */
	async decryptPendingMessages(): Promise<void> {
		return undefined;
	}
}
