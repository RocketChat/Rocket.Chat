import { api, ClientSafeError, FederationMatrix } from '@rocket.chat/core-services';
import { isRoomNativeFederated, type IMessage, type IRoom, type IRoomNativeFederated } from '@rocket.chat/core-typings';
import { cronJobs } from '@rocket.chat/cron';
import { EventRejectedError, federationSDK, roomIdSchema } from '@rocket.chat/federation-matrix';
import { isMatrixError, userIdSchema } from '@rocket.chat/federation-sdk';
import { Logger } from '@rocket.chat/logger';
import type { IMatrixLocalSend } from '@rocket.chat/model-typings';
import { getMongoClient, MatrixLocalSends, Messages, Uploads, Users } from '@rocket.chat/models';

import { RoomMessagePermissionError, validateRoomMessagePermissionsAsync } from '../../../../server/lib/authorization/canSendMessage';
import { hasPermissionAsync } from '../../../../server/lib/authorization/hasPermission';
import { i18n } from '../../../../server/lib/i18n';
import { isMatrixOriginalRelation } from '../../../../server/lib/messages/matrixEnvelope';
import {
	matrixEditDigest,
	matrixMessageDigest,
	matrixRetryInterval,
	queueMatrixEdit,
	type MatrixEditAdmission,
} from '../../../../server/lib/messages/matrixLocalSend';
import { refreshMatrixReplacement } from '../../../../server/lib/messages/matrixReplacement';
import { notifyOnMessageChange } from '../../../../server/lib/notifyListener';
import { settings } from '../../../../server/settings';
import { getSubscribedMatrixRoom, matrixDeliveryEnabled, matrixDirectoryOutage } from '../../api/matrixDelivery';
import { matrixAudience, resolveMatrixDeviceRoom } from '../../api/matrixDeviceRoom';
import { getLiveMatrixUser } from './matrixDeviceLifecycle';

const logger = new Logger('MatrixLocalCommit');
const job = 'Matrix_Local_Commit';
let scheduled = false;

class SendRevoked extends Error {}

export async function hasCurrentMatrixAudience(
	room: IRoom,
	username: string,
	device: { id: string; revision: string },
	audience: string,
	membership?: string,
) {
	if (!matrixDeliveryEnabled() || !isRoomNativeFederated(room) || !username) return false;
	const userId = `@${username}:${federationSDK.getConfig('serverName')}`;
	const roomId = roomIdSchema.parse(room.federation.mrid);
	for (let attempt = 0; ; attempt++) {
		const state = await federationSDK.getLatestRoomState(roomId);
		const context = resolveMatrixDeviceRoom(userId, room, state, 'send');
		if (!context || context.membership !== membership || matrixAudience(context.roomId, state, device.revision) !== audience) return false;
		if ((await federationSDK.e2ee.status(userId, device.id)) !== 'active') return false;
		try {
			const revision = await federationSDK.e2ee.revision(context.peers);
			return matrixDeliveryEnabled() && revision === device.revision;
		} catch (error) {
			// Recheck authorization once before admission, never replay a send or adopt a different audience.
			if (
				attempt === 0 &&
				error instanceof Error &&
				'code' in error &&
				error.code === 'M_MATRIX_DIRECTORY_CONFLICT' &&
				'revision' in error &&
				error.revision === device.revision
			)
				continue;
			const outage = matrixDirectoryOutage(error);
			if (outage) throw new ClientSafeError(outage.errorType, outage.error);
			throw error;
		}
	}
}

function requireOriginalMessage(message: IMessage | null, pending: IMatrixLocalSend): asserts message is IMessage {
	if (
		!message ||
		message._hidden ||
		'editedAt' in message ||
		message.t !== 'e2e' ||
		message.msg !== '' ||
		message.content?.algorithm !== 'm.megolm.v1.aes-sha2' ||
		!message.content.ciphertext ||
		!message.content.session_id
	) {
		throw new SendRevoked('Matrix message is no longer available');
	}
	const { edit } = pending;
	if (edit) {
		const relation = message.content['m.relates_to'];
		if (
			message._id !== edit.originalId ||
			message.federation?.version !== 1 ||
			message.federation.sender !== pending.sender ||
			message.federation.eventId !== edit.content['m.relates_to']?.event_id ||
			edit.content['m.relates_to']?.rel_type !== 'm.replace' ||
			!isMatrixOriginalRelation(message.tmid, relation) ||
			message.file ||
			message.fileUpload ||
			message.files?.length ||
			message.attachments?.length ||
			message.matrixMedia !== undefined ||
			matrixEditDigest(message, edit.content) !== pending.digest
		) {
			throw new SendRevoked('Matrix message is unavailable for editing');
		}
	} else if (matrixMessageDigest(message) !== pending.digest) {
		throw new SendRevoked('Matrix message is no longer available');
	}
}

async function requireEditPermission(original: IMessage) {
	const { rid, u, ts } = original;
	if (!settings.get('Message_AllowEditing') && !(await hasPermissionAsync(u._id, 'edit-message', rid))) {
		throw new SendRevoked('Matrix message editing is disabled');
	}
	const minutes = settings.get<number>('Message_AllowEditing_BlockEditInMinutes');
	if (
		minutes &&
		Date.now() - ts.getTime() >= minutes * 60_000 &&
		!(await hasPermissionAsync(u._id, 'bypass-time-limit-edit-and-delete', rid))
	) {
		throw new SendRevoked('Matrix message editing time expired');
	}
	if (await Uploads.findMatrixMediaByMessageIds([original._id]).next()) throw new SendRevoked('Matrix attachments cannot be edited');
}

function currentPeers(pending: IMatrixLocalSend, room: IRoomNativeFederated, state: Parameters<typeof matrixAudience>[1]) {
	const context = resolveMatrixDeviceRoom(pending.sender, room, state, 'send');
	if (
		!context ||
		context.roomId !== pending.roomId ||
		context.membership !== pending.membership ||
		room.federation.encryption?.algorithm !== 'm.megolm.v1.aes-sha2' ||
		matrixAudience(context.roomId, state, pending.revision) !== pending.audience
	) {
		throw new SendRevoked('Matrix audience changed');
	}
	return context.peers;
}

async function admit(pending: IMatrixLocalSend, message: IMessage, retry: boolean) {
	if (!matrixDeliveryEnabled()) throw new Error('Matrix delivery paused');
	const { admissionId, digest, deviceId, revision, sender } = pending;
	const roomId = roomIdSchema.parse(pending.roomId);
	const room = await getSubscribedMatrixRoom(message.rid, message.u._id);
	if (!room) throw new SendRevoked('Matrix subscription unavailable');
	const peers = currentPeers(pending, room, await federationSDK.getLatestRoomState(roomId));
	if (retry) {
		const user = await getLiveMatrixUser(message.u._id, sender, deviceId);
		if (!user || !(await FederationMatrix.canUserAccessFederation(user))) throw new SendRevoked('Matrix send access revoked');
		if ((await federationSDK.e2ee.status(sender, deviceId)) !== 'active' || (await federationSDK.e2ee.revision(peers)) !== revision) {
			throw new SendRevoked('Matrix device access changed');
		}
	}
	return federationSDK.admitEncryptedEvent(roomId, { ...(pending.edit?.content ?? message.content) }, userIdSchema.parse(sender), {
		id: admissionId,
		digest,
		deviceId,
		peers,
		revision,
		async authorize(state, session, db) {
			const [user, subscribed, current, work] = await Promise.all([
				getLiveMatrixUser(message.u._id, sender, deviceId),
				getSubscribedMatrixRoom(message.rid, message.u._id),
				Messages.findOneById(message._id, { readPreference: 'primary' }),
				MatrixLocalSends.findOneById(pending._id, { readPreference: 'primary' }),
			]);
			if (
				!user ||
				!subscribed ||
				work?.admissionId !== admissionId ||
				work.digest !== digest ||
				!(await FederationMatrix.canUserAccessFederation(user))
			) {
				throw new SendRevoked('Matrix send access revoked');
			}
			requireOriginalMessage(current, pending);
			if (pending.edit) await requireEditPermission(current);
			else if (current.federation) throw new SendRevoked('Matrix message already projected');
			currentPeers(pending, subscribed, state);
			await validateRoomMessagePermissionsAsync(subscribed, user);
			if (!matrixDeliveryEnabled()) throw new Error('Matrix delivery paused');
			// A cancellation on another replica must conflict with the room event before either can commit.
			if (!pending.edit && !(await MatrixLocalSends.markCommitted(db, session, pending)).matchedCount) {
				throw new SendRevoked('Matrix send cancelled');
			}
		},
	});
}

function denied(error: unknown): error is Error {
	if (error instanceof SendRevoked || error instanceof RoomMessagePermissionError || error instanceof EventRejectedError) return true;
	if (!isMatrixError(error)) return false;
	return (
		error.code === 'M_FORBIDDEN' ||
		error.code === 'M_INACTIVE_DEVICE' ||
		error.code === 'M_STALE_REVISION' ||
		error.code === 'M_INVALID_SENDER' ||
		error.code === 'M_RECEIPT_CONFLICT'
	);
}

async function receipt({ admissionId, digest }: IMatrixLocalSend) {
	try {
		return await federationSDK.getEncryptedEventReceipt(admissionId, digest);
	} catch (error) {
		if (isMatrixError(error) && error.code === 'M_RECEIPT_CONFLICT') throw new SendRevoked(error.message);
		throw error;
	}
}

async function resolveEvent(pending: IMatrixLocalSend, message: IMessage, retry: boolean) {
	// Logout cannot invalidate the projection of an already committed PDU.
	if (retry || !pending.edit) {
		const prior = await receipt(pending);
		if (prior) return prior;
	}
	if (message.federation && !pending.edit) throw new SendRevoked('Unverified Matrix projection');
	try {
		return await admit(pending, message, retry);
	} catch (error) {
		if (!denied(error)) throw error;
		const concurrent = await receipt(pending);
		if (concurrent) return concurrent;
		throw new SendRevoked(error.message);
	}
}

function requireProjection(message: IMessage | null, pending: IMatrixLocalSend, envelope: NonNullable<IMessage['federation']>) {
	requireOriginalMessage(message, pending);
	if (
		message.federation?.eventId !== envelope.eventId ||
		message.federation.sender !== envelope.sender ||
		message.federation.originServerTs !== envelope.originServerTs ||
		message.federation.version !== envelope.version
	) {
		throw new SendRevoked('Matrix send superseded');
	}
	return message;
}

async function project(pending: IMatrixLocalSend, message: IMessage, envelope: NonNullable<IMessage['federation']>) {
	const { _id, admissionId } = pending;
	if (message.federation) {
		requireProjection(message, pending, envelope);
		return;
	}
	await getMongoClient().withSession((session) =>
		session.withTransaction(
			async () => {
				const work = await MatrixLocalSends.findOneById(_id, { session });
				if (work?.admissionId === admissionId && work.digest === pending.digest) {
					const result = await Messages.setPendingMatrixEnvelope(message, envelope, { session });
					if (result.matchedCount) {
						// Count only the first projection, including when recovery wins the race with a foreground send.
						if (message.tmid) await Messages.countProjectedMatrixReply(message.tmid, message.rid, message.ts, session);
						return;
					}
				}
				requireProjection(await Messages.findOneById(_id, { session }), pending, envelope);
			},
			{ writeConcern: { w: 'majority' } },
		),
	);
}

async function cancelAdmission(pending: IMatrixLocalSend, message: IMessage | null) {
	return getMongoClient().withSession((session) =>
		session.withTransaction(
			async () => {
				const removed = await MatrixLocalSends.removeMatchingAdmission(pending, session);
				if (!removed.deletedCount) {
					const work = await MatrixLocalSends.findOneById(pending._id, { session });
					if (work?.committed && work.admissionId === pending.admissionId && work.digest === pending.digest) {
						throw new Error('Matrix receipt awaiting projection');
					}
					return false;
				}
				if (!message) return false;
				if (pending.edit) return matrixEditDigest(message, pending.edit.content) === pending.digest;
				if (matrixMessageDigest(message) !== pending.digest || !(await Messages.removePendingMatrixMessage(message, session))) return false;
				if (pending.media) {
					await Uploads.releaseMatrixMedia(pending.media, message._id, message.rid, pending.roomId, message.u._id, session);
				}
				return true;
			},
			{ writeConcern: { w: 'majority' } },
		),
	);
}

async function finish(pending: IMatrixLocalSend, retry: boolean) {
	const { _id, admissionId, sender } = pending;
	const message = await Messages.findOneById(pending.edit?.originalId ?? _id, { readPreference: 'primary' });
	let event: { eventId: string; originServerTs: number };
	try {
		requireOriginalMessage(message, pending);
		event = await resolveEvent(pending, message, retry);
	} catch (error) {
		if (!(error instanceof SendRevoked)) throw error;
		const cancelled = await cancelAdmission(pending, message);
		if (retry && cancelled && message) {
			const account = await Users.findOneById(message.u._id, { projection: { language: 1 } });
			await api.broadcast('notify.ephemeralMessage', message.u._id, message.rid, {
				msg: i18n.t('Message_not_sent_try_again', { lng: account?.language }),
			});
		}
		throw error;
	}

	if (pending.edit) {
		const refreshed = await refreshMatrixReplacement(message);
		if (
			retry &&
			refreshed.federation?.replacement?.eventId === event.eventId &&
			message.federation?.replacementRevision === refreshed.federation?.replacementRevision
		) {
			// Publication may have stopped after the projection was persisted.
			await notifyOnMessageChange({ id: refreshed._id, data: refreshed });
		}
		await MatrixLocalSends.removeAdmission(_id, admissionId);
		return refreshed;
	}
	const envelope = { version: 1, eventId: event.eventId, sender, originServerTs: event.originServerTs };
	await project(pending, message, envelope);
	if (retry) {
		// Keep the receipt recoverable through publication, without repeating save hooks or admission.
		const projected = requireProjection(await Messages.findOneById(_id, { readPreference: 'primary' }), pending, envelope);
		await notifyOnMessageChange({ id: _id, data: projected });
		if (projected.tmid) await notifyOnMessageChange({ id: projected.tmid });
		await MatrixLocalSends.removeAdmission(_id, admissionId);
	}
	message.federation = envelope;
	return message;
}

export async function commitLocalMatrixEdit(pending: MatrixEditAdmission, original: IMessage, room: IRoom) {
	try {
		if (!matrixDeliveryEnabled()) throw new Error('Matrix delivery paused');
		requireOriginalMessage(original, pending);
		const { deviceId, revision, audience, membership } = pending;
		if (await receipt(pending)) return await refreshMatrixReplacement(original);
		await requireEditPermission(original);
		if (!(await hasCurrentMatrixAudience(room, original.u.username, { id: deviceId, revision }, audience, membership))) {
			throw new SendRevoked('Matrix audience changed');
		}
		await queueMatrixEdit(pending);
		return await finish(pending, false);
	} catch (error) {
		if (error instanceof ClientSafeError) throw error;
		if (error instanceof SendRevoked) {
			throw new ClientSafeError('error-not-allowed', 'Matrix message is unavailable for editing');
		}
		throw new ClientSafeError('error-matrix-edit-unconfirmed', 'Matrix edit could not be confirmed. Retry the same edit.');
	}
}

export async function commitLocalMatrixMessage(id: string) {
	const pending = await MatrixLocalSends.findOneById(id, { readPreference: 'primary' });
	const saved =
		pending && !pending.edit
			? await finish(pending, false)
			: await Messages.findOneById(id, { projection: { federation: 1 }, readPreference: 'primary' });
	if (!saved?.federation?.eventId) throw new Error('Missing Matrix send authorization');
	return saved.federation;
}

export async function recoverLocalMatrixMessages() {
	const now = new Date();
	for (let remaining = 20; remaining > 0 && matrixDeliveryEnabled(); remaining--) {
		const pending = await MatrixLocalSends.claimNextDue(now, new Date(Date.now() + matrixRetryInterval));
		if (!pending) return;
		try {
			await finish(pending, true);
		} catch (error) {
			logger.warn(error instanceof SendRevoked ? 'Cancelled stale Matrix send' : 'Matrix send recovery failed; will retry');
		}
	}
}

export async function configureMatrixLocalRecovery() {
	const enabled = matrixDeliveryEnabled();
	if (enabled === scheduled) return;
	if (!enabled) {
		await cronJobs.remove(job);
		scheduled = false;
		return;
	}
	await cronJobs.add(job, '* * * * *', recoverLocalMatrixMessages, { renewLock: true });
	scheduled = true;
	void recoverLocalMatrixMessages().catch(() => logger.warn('Matrix send recovery unavailable; will retry'));
}
