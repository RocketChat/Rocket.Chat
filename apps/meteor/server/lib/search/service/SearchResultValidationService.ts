import type { IRoom, IUser } from '@rocket.chat/core-typings';
import { Users, Rooms } from '@rocket.chat/models';
import { isTruthy } from '@rocket.chat/tools';
import mem from 'mem';
import { Meteor } from 'meteor/meteor';

import { isMatrixEncryptedMessage } from '../../../../lib/isMatrixEncryptedMessage';
import { canAccessRoomAsync } from '../../authorization';
import { keepPublicAuthorFields } from '../../messages/keepPublicAuthorFields';
import { SearchLogger } from '../logger/logger';
import type { IRawSearchResult, ISearchResult } from '../model/ISearchResult';

export class SearchResultValidationService {
	private getSubscription = mem(async (rid: IRoom['_id'], uid?: IUser['_id']) => {
		if (!rid) {
			return;
		}

		const room = await Rooms.findOneById(rid);
		if (!room) {
			return;
		}

		if (!uid || !(await canAccessRoomAsync(room, { _id: uid }))) {
			return;
		}

		return room;
	});

	private getUser = mem(async (uid: IUser['_id']) => {
		if (!uid) {
			return;
		}

		return Users.findOneById(uid, { projection: { username: 1 } });
	});

	async validateSearchResult(result: IRawSearchResult): Promise<ISearchResult> {
		const uid = Meteor.userId() ?? undefined;

		const validatedResult: ISearchResult = {};

		// get subscription for message
		if (result.message) {
			validatedResult.message = {
				docs: (
					await Promise.all(
						result.message.docs.map(async (msg) => {
							if (isMatrixEncryptedMessage(msg)) {
								return undefined;
							}
							const user = await this.getUser(msg.u._id);
							const subscription = await this.getSubscription(msg.rid, uid);

							if (subscription) {
								SearchLogger.debug({
									msg: 'User can access message',
									userId: uid,
									roomId: msg.rid,
								});
								return {
									...keepPublicAuthorFields(msg),
									user: msg.u._id,
									r: { name: subscription.name, t: subscription.t },
									username: user?.username,
									valid: true,
								};
							}

							SearchLogger.debug({
								msg: 'User cannot access message',
								userId: uid,
								roomId: msg.rid,
							});
							return undefined;
						}),
					)
				).filter(isTruthy),
			};
		}

		if (result.room) {
			result.room.docs = (
				await Promise.all(
					result.room.docs.map(async (room) => {
						const subscription = await this.getSubscription(room._id, uid);

						if (!subscription) {
							SearchLogger.debug({
								msg: 'User cannot access room',
								userId: uid,
								roomId: room._id,
							});
							return undefined;
						}

						SearchLogger.debug({
							msg: 'User can access room',
							userId: uid,
							roomId: room._id,
						});

						return {
							...room,
							valid: true,
							t: subscription.t,
							name: subscription.name,
						};
					}),
				)
			).filter(isTruthy);
		}

		return validatedResult;
	}
}
