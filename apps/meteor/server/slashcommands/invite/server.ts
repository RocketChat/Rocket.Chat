import { api, FederationMatrix, isClientSafeError, ClientSafeError } from '@rocket.chat/core-services';
import type { IUser, SlashCommandCallbackParams } from '@rocket.chat/core-typings';
import { isBannedSubscription } from '@rocket.chat/core-typings';
import { validateFederatedUsername } from '@rocket.chat/federation-matrix';
import { Logger } from '@rocket.chat/logger';
import { Subscriptions, Users, Rooms } from '@rocket.chat/models';

import { i18n } from '../../lib/i18n';
import { slashCommands } from '../../lib/utils/slashCommand';
import { addUsersToRoomMethod, sanitizeUsername } from '../../meteor-methods/rooms/addUsersToRoom';
import { FederationActions } from '../../services/room/hooks/BeforeFederationActions';
import { settings } from '../../settings';

const logger = new Logger('SlashCommandInvite');

// Type guards for the error
function isStringError(error: unknown): error is { error: string } {
	return typeof (error as any)?.error === 'string';
}

/*
 * Invite is a named function that will replace /invite commands
 * @param {Object} message - The message object
 */
slashCommands.add({
	command: 'invite',
	callback: async ({ params, message, userId }: SlashCommandCallbackParams<'invite'>): Promise<void> => {
		let usernames = params
			.split(/[\s,]/)
			.map((username) => sanitizeUsername(username))
			.filter((a) => a !== '');
		if (usernames.length === 0) {
			return;
		}

		// Get room information for federation check
		const room = await Rooms.findOneById(message.rid);
		if (!room) {
			void api.broadcast('notify.ephemeralMessage', userId, message.rid, {
				msg: i18n.t('error-invalid-room', { lng: settings.get('Language') || 'en' }),
			});
			return;
		}

		// Ensure federated users exist locally before looking them up
		const federatedUsernames = usernames.filter((u) => validateFederatedUsername(u)) as string[];
		if (federatedUsernames.length > 0) {
			if (FederationActions.shouldPerformFederationAction(room)) {
				const disallowedUsernames = await FederationMatrix.findUsersFromDisallowedDomains(federatedUsernames);
				if (disallowedUsernames.length > 0) {
					void api.broadcast('notify.ephemeralMessage', userId, message.rid, {
						msg: i18n.t('error-federation-domain-not-allowed', { lng: settings.get('Language') || 'en' }),
					});
					usernames = usernames.filter((username) => !disallowedUsernames.includes(username));
					if (usernames.length === 0) {
						return;
					}
				}
				await FederationMatrix.ensureFederatedUsersExistLocally(
					federatedUsernames.filter((username) => !disallowedUsernames.includes(username)),
				);
			} else {
				void api.broadcast('notify.ephemeralMessage', userId, message.rid, {
					msg: i18n.t('You_cannot_add_external_users_to_non_federated_room', { lng: settings.get('Language') || 'en' }),
				});
				// These federated users shouldn't be invited and we already broadcasted the error message
				usernames = usernames.filter((username) => {
					return !federatedUsernames.includes(username);
				});
				if (usernames.length === 0) {
					return;
				}
			}
		}

		const users = await Users.findByUsernames(usernames).toArray();
		if (users.length === 0) {
			void api.broadcast('notify.ephemeralMessage', userId, message.rid, {
				msg: i18n.t('User_doesnt_exist', {
					interpolation: { escapeValue: false },
					username: usernames.join(' @'),
					lng: settings.get('Language') || 'en',
				}),
			});
			return;
		}

		const usersFiltered: IUser[] = [];

		for (const user of users) {
			const subscription = await Subscriptions.findOneByRoomIdAndUserId(message.rid, user._id, {
				projection: { _id: 1, status: 1 },
			});
			if (subscription == null || isBannedSubscription(subscription)) {
				usersFiltered.push(user);
				continue;
			}
			const usernameStr = user.username as string;
			void api.broadcast('notify.ephemeralMessage', userId, message.rid, {
				msg: i18n.t('Username_is_already_in_here', {
					interpolation: { escapeValue: false },
					username: usernameStr,
					lng: settings.get('Language') || 'en',
				}),
			});
		}

		const inviter = await Users.findOneById(userId);

		if (!inviter) {
			throw new ClientSafeError('error-user-not-found', 'Inviter not found', {
				method: 'slashcommand-invite',
			});
		}

		await Promise.all(
			usersFiltered.map(async (user) => {
				try {
					// TODO: Refactor this to return an error if some user fails to be added
					return await addUsersToRoomMethod(
						userId,
						{
							rid: message.rid,
							users: [user.username || ''],
						},
						inviter,
					);
				} catch (e: unknown) {
					if (isClientSafeError(e)) {
						if (e.error === 'error-app-prevented' && e.reason) {
							void api.broadcast('notify.ephemeralMessage', userId, message.rid, { msg: e.reason });
							return;
						}

						const translationKey = typeof e.error === 'string' && i18n.exists(e.error) ? e.error : undefined;

						if (!translationKey) {
							logger.error({ msg: 'Failed to invite user to room', err: e, rid: message.rid, uid: userId });
						}

						void api.broadcast('notify.ephemeralMessage', userId, message.rid, {
							msg: i18n.t(translationKey ?? 'Error_something_went_wrong', {
								lng: settings.get('Language') || 'en',
							}),
						});
						return;
					}

					if (isStringError(e)) {
						const { error } = e;
						if (error === 'error-federated-users-in-non-federated-rooms') {
							void api.broadcast('notify.ephemeralMessage', userId, message.rid, {
								msg: i18n.t('You_cannot_add_external_users_to_non_federated_room', { lng: settings.get('Language') || 'en' }),
							});
						} else if (error === 'cant-invite-for-direct-room') {
							void api.broadcast('notify.ephemeralMessage', userId, message.rid, {
								msg: i18n.t('Cannot_invite_users_to_direct_rooms', { lng: settings.get('Language') || 'en' }),
							});
						} else {
							void api.broadcast('notify.ephemeralMessage', userId, message.rid, {
								msg: i18n.t(error, { lng: settings.get('Language') || 'en' }),
							});
						}
					}
				}
			}),
		);
	},
	options: {
		description: 'Invite_user_to_join_channel',
		params: '@username',
		permission: 'add-user-to-joined-room',
	},
});
