import { Apps, AppEvents } from '@rocket.chat/apps';
import { Room } from '@rocket.chat/core-services';
import type { ILivechatVisitor, IOmnichannelRoom, IUser, UserStatus } from '@rocket.chat/core-typings';
import {
	LivechatVisitors,
	LivechatCustomField,
	LivechatInquiry,
	LivechatRooms,
	Messages,
	ReadReceipts,
	ReadReceiptsArchive,
	LivechatContacts,
	Uploads,
	Users,
} from '@rocket.chat/models';
import UAParser from 'ua-parser-js';

import { hasPermissionAsync } from '../authorization/hasPermission';
import { i18n } from '../i18n';
import { FileUpload } from '../media/file-upload';
import { notifyOnSubscriptionChanged, notifyOnLivechatInquiryChanged, notifyOnLivechatInquiryChangedByToken } from '../notifyListener';
import { waitForGuestHistoryWritesToFinish, withGuestHistoryCleanupLease } from './guestHistoryWriteLease';
import { parseAgentCustomFields } from './Helper';
import type { ICRMData } from './localTypes';
import { livechatLogger } from './logger';

export async function saveGuest(
	guestData: Pick<ILivechatVisitor, '_id' | 'name' | 'livechatData'> & { email?: string; phone?: string },
	userId: string,
) {
	const { _id, name, email, phone, livechatData = {} } = guestData;

	const visitor = await LivechatVisitors.findOneById(_id, { projection: { _id: 1 } });
	if (!visitor) {
		throw new Error('error-invalid-visitor');
	}

	livechatLogger.debug({ msg: 'Saving guest', guestData });
	const updateData = {
		...(name && { name }),
		...(email && { email }),
		...(phone && { phone }),
		livechatData: {},
	};

	const customFields: Record<string, any> = {};

	if ((!userId || (await hasPermissionAsync(userId, 'edit-livechat-room-customfields'))) && Object.keys(livechatData).length) {
		livechatLogger.debug({ msg: 'Saving custom fields for visitor', visitorId: _id, livechatData });
		for await (const field of LivechatCustomField.findByScope('visitor')) {
			if (!Object.hasOwn(livechatData, field._id)) {
				continue;
			}
			const rawValue = livechatData[field._id];
			// oxlint-disable-next-line typescript/no-base-to-string -- TODO: reject non-string values on the next major; clients still send arrays (['VIP'] is saved as 'VIP')
			const value = rawValue ? String(rawValue).trim() : '';
			if (value !== '' && field.regexp !== undefined && field.regexp !== '') {
				const regexp = new RegExp(field.regexp);
				if (!regexp.test(value)) {
					throw new Error(i18n.t('error-invalid-custom-field-value'));
				}
			}
			customFields[field._id] = value;
		}
		updateData.livechatData = customFields;
		livechatLogger.debug({
			msg: 'About to update custom fields for visitor',
			visitorId: _id,
			customFieldCount: Object.keys(customFields).length,
		});
	}
	const ret = await LivechatVisitors.saveGuestById(_id, updateData);

	setImmediate(() => {
		void Apps.self?.triggerEvent(AppEvents.IPostLivechatGuestSaved, _id);
	});

	return ret;
}

export async function removeGuest({ _id }: { _id: string }) {
	return withGuestHistoryCleanupLease(_id, async () => {
		await waitForGuestHistoryWritesToFinish(_id);
		await cleanGuestHistory(_id);
		return LivechatVisitors.disableById(_id);
	});
}

export async function removeContactsByVisitorId({ _id }: { _id: string }) {
	// A visitor shouldn't have many contacts associated, so we can remove them like this
	const contacts = await LivechatContacts.findAllByVisitorId(_id).toArray();
	if (!contacts.length) {
		livechatLogger.debug({ msg: 'No contacts found for visitor', visitorId: _id });
		await removeGuest({ _id });
	}

	// And a contact shouldn't have many channels associated, so we can do this
	livechatLogger.debug({ msg: 'Removing channels for contacts', visitorId: _id, contacts: contacts.map(({ _id }) => _id) });
	for (const contact of contacts) {
		for (const { visitor } of contact.channels) {
			await removeGuest({ _id: visitor.visitorId });
		}

		await LivechatContacts.disableByVisitorId(_id);
	}
}

/**
 * Clears a guest's room history and inquiries before the guest is disabled.
 */
async function cleanGuestHistory(_id: string) {
	// This shouldn't be possible, but just in case
	if (!_id) {
		throw new Error('error-invalid-guest');
	}

	const rooms: Pick<IOmnichannelRoom, '_id'>[] = await LivechatRooms.findByVisitorId(_id, { projection: { _id: 1 } }).toArray();
	const roomIds = rooms.map(({ _id }) => _id);
	if (roomIds.length) {
		const { completedRoomIds, errors: cleanupErrors } = await removeGuestRoomFilesAndSubscriptions(roomIds);

		if (completedRoomIds.length) {
			const cleanupResults = await Promise.allSettled([
				Messages.removeByRoomIds(completedRoomIds),
				ReadReceipts.removeByRoomIds(completedRoomIds),
				ReadReceiptsArchive.removeByRoomIds(completedRoomIds),
			]);
			cleanupErrors.push(...cleanupResults.flatMap((result) => (result.status === 'rejected' ? [result.reason as unknown] : [])));
		}

		throwCleanupErrors(cleanupErrors, 'error-cleaning-guest-history');
	}

	if (roomIds.length) {
		// A visitor upload to a closed room is rejected, so closing the rooms first leaves none behind after the sweep.
		await LivechatRooms.closeOpenRoomsByVisitorId(_id, new Date());
		await removeRemainingRoomUploads(roomIds);
	}

	// The rooms are what a retry uses to find the uploads left by a failed cleanup, so they go last.
	await LivechatRooms.removeByVisitorId(_id);

	const livechatInquiries = await LivechatInquiry.findByVisitorIds([_id]).toArray();
	await LivechatInquiry.removeByIds(livechatInquiries.map(({ _id }) => _id));
	void notifyOnLivechatInquiryChanged(livechatInquiries, 'removed');
}

const GUEST_ROOM_CLEANUP_CONCURRENCY = 5;

/**
 * Removes each room's uploads and subscriptions with bounded concurrency, and reports which rooms are ready for their history to be deleted.
 */
async function removeGuestRoomFilesAndSubscriptions(roomIds: string[]) {
	let nextRoomIndex = 0;
	const errors: unknown[] = [];
	const completedRoomIds = new Set<string>();
	const workerCount = Math.min(roomIds.length, GUEST_ROOM_CLEANUP_CONCURRENCY);

	await Promise.all(
		Array.from({ length: workerCount }, async () => {
			while (nextRoomIndex < roomIds.length) {
				const roomId = roomIds[nextRoomIndex++];
				try {
					await FileUpload.removeFilesByRoomId(roomId);
					await Room.removeRoomSubscriptions(roomId, {
						async onTrash(doc) {
							void notifyOnSubscriptionChanged(doc, 'removed');
						},
					});
					completedRoomIds.add(roomId);
				} catch (error) {
					errors.push(error);
				}
			}
		}),
	);

	return { completedRoomIds: roomIds.filter((roomId) => completedRoomIds.has(roomId)), errors };
}

/**
 * Removes uploads still stored for the guest's rooms, including those whose upload finished while cleanup was running.
 */
async function removeRemainingRoomUploads(roomIds: string[]) {
	const uploadStore = FileUpload.getStore('Uploads');
	for await (const upload of Uploads.findByRoomIds(roomIds, { projection: { _id: 1 } })) {
		await uploadStore.deleteById(upload._id);
	}
}

/**
 * Rethrows a single cleanup error unchanged and groups multiple failures after all work settles.
 */
function throwCleanupErrors(errors: unknown[], message: string): void {
	if (errors.length === 1) {
		throw errors[0];
	}
	if (errors.length > 1) {
		throw new AggregateError(errors, message);
	}
}

export async function getLivechatRoomGuestInfo(room: IOmnichannelRoom) {
	const visitor = await LivechatVisitors.findOneEnabledById(room.v._id);
	if (!visitor) {
		throw new Error('error-invalid-visitor');
	}

	const agent = room.servedBy?._id
		? await Users.findOneById<Pick<IUser, '_id' | 'customFields' | 'name' | 'username' | 'emails'>>(room.servedBy?._id, {
				projection: { _id: 1, customFields: 1, name: 1, username: 1, emails: 1 },
			})
		: null;

	const ua = new UAParser();
	ua.setUA(visitor.userAgent || '');

	const postData: ICRMData = {
		_id: room._id,
		label: room.fname || room.label, // using same field for compatibility
		topic: room.topic,
		createdAt: room.ts,
		lastMessageAt: room.lm,
		tags: room.tags,
		customFields: room.livechatData,
		visitor: {
			_id: visitor._id,
			token: visitor.token,
			name: visitor.name,
			username: visitor.username,
			department: visitor.department,
			ip: visitor.ip,
			os: ua.getOS().name && `${ua.getOS().name} ${ua.getOS().version}`,
			browser: ua.getBrowser().name && `${ua.getBrowser().name} ${ua.getBrowser().version}`,
			customFields: visitor.livechatData,
		},
	};

	if (agent) {
		const customFields = parseAgentCustomFields(agent.customFields);

		postData.agent = {
			_id: agent._id,
			username: agent.username,
			name: agent.name,
			...(customFields && { customFields }),
		};

		if (agent.emails && agent.emails.length > 0) {
			postData.agent.email = agent.emails[0].address;
		}
	}

	if (room.crmData) {
		postData.crmData = room.crmData;
	}

	if (visitor.visitorEmails && visitor.visitorEmails.length > 0) {
		postData.visitor.email = visitor.visitorEmails;
	}
	if (visitor.phone && visitor.phone.length > 0) {
		postData.visitor.phone = visitor.phone;
	}

	return postData;
}

export async function notifyGuestStatusChanged(token: string, status: UserStatus) {
	const [, inquiryVisitorStatus] = await Promise.all([
		LivechatRooms.updateVisitorStatus(token, status),
		LivechatInquiry.updateVisitorStatus(token, status),
	]);

	if (inquiryVisitorStatus.modifiedCount) {
		void notifyOnLivechatInquiryChangedByToken(token, 'updated', { v: { status } });
	}
}
