import { Apps, AppEvents } from '@rocket.chat/apps';
import { ClientSafeError, Presence, StatusVisibility } from '@rocket.chat/core-services';
import { isUserFederated, UserStatus } from '@rocket.chat/core-typings';
import type { IUser, IRole, IUserSettings, RequiredField } from '@rocket.chat/core-typings';
import type { Updater } from '@rocket.chat/model-typings';
import { Users } from '@rocket.chat/models';
import type { ClientSession } from 'mongodb';

import { wrapInSessionTransaction, onceTransactionCommitedSuccessfully } from '../../../database/utils';
import type { UserChangedAuditStore } from '../../auditServerEvents/userChanged';
import { generatePassword } from '../../auth/generatePassword';
import { passwordPolicy } from '../../auth/passwordPolicy';
import { hasPermissionAsync } from '../../authorization/hasPermission';
import { callbacks } from '../../callbacks';
import { notifyOnUserChange } from '../../notifyListener';
import { shouldBreakInVersion } from '../../shouldBreakInVersion';
import { resolveUsersByUsernames } from '../../statusVisibility/resolveUsers';
import { saveCustomFields } from '../saveCustomFields';
import { saveUserIdentity } from '../saveUserIdentity';
import { setEmail } from '../setEmail';
import { handleBio } from './handleBio';
import { handleNickname } from './handleNickname';
import { saveNewUser } from './saveNewUser';
import { sendPasswordEmail } from './sendUserEmail';
import { setPasswordUpdater } from './setPasswordUpdater';
import { validateUserData } from './validateUserData';
import { validateUserEditing } from './validateUserEditing';

const isBroken = shouldBreakInVersion('9.0.0');

export type SaveUserData = {
	_id?: IUser['_id'];
	setRandomPassword?: boolean;

	password?: string;
	requirePasswordChange?: boolean;

	username?: string;
	name?: string;

	statusText?: string;
	email?: string;
	verified?: boolean;

	bio?: string;
	nickname?: string;

	roles?: IRole['_id'][];
	settings?: Partial<IUserSettings>;
	language?: string;

	joinDefaultChannels?: boolean;
	sendWelcomeEmail?: boolean;

	customFields?: Record<string, any>;
	active?: boolean;
	presenceDisabledByAdmin?: boolean;
	statusVisibilityDeniedByAdmin?: string[];

	sipExtension?: string;
	phones?: IUser['phones'];
};
export type UpdateUserData = RequiredField<SaveUserData, '_id'>;
export const isUpdateUserData = (params: SaveUserData): params is UpdateUserData => '_id' in params && !!params._id;

type SaveUserOptions = {
	auditStore?: UserChangedAuditStore;
};

const findUserById = async (uid: IUser['_id']): Promise<IUser> => {
	const user = await Users.findOneById(uid);
	if (!user) {
		throw new ClientSafeError('error-invalid-user', 'Invalid user');
	}

	return user;
};

const STATUS_TEXT_MAX_LENGTH = 120;

const getChangedStatusText = async (user: IUser, { statusText, presenceDisabledByAdmin }: SaveUserData): Promise<string | undefined> => {
	const text = statusText?.trim().substring(0, STATUS_TEXT_MAX_LENGTH);

	if (text === undefined || text === (user.statusText ?? '')) {
		return undefined;
	}

	// this same save may be flipping the flag, and the service still answers for the state before the transaction
	const presenceDisabled = presenceDisabledByAdmin ?? (await StatusVisibility.isPresenceDisabledFor(user._id));

	return presenceDisabled ? undefined : text;
};

const isExpired = (expiresAt?: Date): boolean => expiresAt != null && new Date(expiresAt).getTime() < Date.now();

const getOwnStatus = ({ statusDefault, statusSource, previousState }: IUser): UserStatus => {
	if (!statusSource || statusSource === 'manual') {
		return statusDefault ?? UserStatus.ONLINE;
	}

	if (previousState?.statusSource === 'manual' && !isExpired(previousState.statusExpiresAt)) {
		return previousState.statusDefault;
	}

	return UserStatus.ONLINE;
};

const applyRandomPasswordRequest = (userData: SaveUserData): boolean => {
	let sendPassword = false;

	if (Object.hasOwn(userData, 'setRandomPassword')) {
		if (userData.setRandomPassword) {
			userData.password = generatePassword();
			userData.requirePasswordChange = true;
			sendPassword = true;
		}

		delete userData.setRandomPassword;
	}

	return sendPassword;
};

const setProfileFields = (updater: Updater<IUser>, userData: SaveUserData): void => {
	if (typeof userData.bio !== 'undefined') {
		handleBio(updater, userData.bio);
	}

	if (typeof userData.nickname !== 'undefined') {
		handleNickname(updater, userData.nickname);
	}

	if (userData.roles) {
		updater.set('roles', userData.roles);
	}
	if (userData.settings) {
		updater.set('settings', { preferences: userData.settings.preferences });
	}

	if (userData.language) {
		updater.set('language', userData.language);
	}

	if (typeof userData.requirePasswordChange !== 'undefined') {
		updater.set('requirePasswordChange', userData.requirePasswordChange);
		if (!userData.requirePasswordChange) {
			updater.unset('requirePasswordChangeReason');
		}
	}
};

const setSipExtension = (updater: Updater<IUser>, userData: SaveUserData, oldUserData: IUser): void => {
	if (typeof userData.sipExtension === 'string' && userData.sipExtension !== (oldUserData?.sipExtension ?? '')) {
		if (userData.sipExtension.trim() === '') {
			updater.unset('sipExtension');
		} else {
			updater.set('sipExtension', userData.sipExtension);
		}
	}
};

const setEmailVerification = (updater: Updater<IUser>, userData: SaveUserData, oldUserData: IUser): void => {
	if (typeof userData.verified === 'boolean') {
		if (oldUserData && 'emails' in oldUserData && oldUserData.emails?.some(({ address }) => address === userData.email)) {
			const index = oldUserData.emails.findIndex(({ address }) => address === userData.email);
			updater.set(`emails.${index}.verified`, userData.verified);
		}
		if (!userData.email) {
			updater.set(`emails.0.verified`, userData.verified);
		}
	}
};

const setPresenceDisabledByAdmin = (updater: Updater<IUser>, userData: SaveUserData, oldUserData: IUser): boolean => {
	const presenceChanged =
		userData.presenceDisabledByAdmin !== undefined && userData.presenceDisabledByAdmin !== (oldUserData?.presenceDisabledByAdmin === true);

	if (presenceChanged) {
		if (userData.presenceDisabledByAdmin) {
			updater.set('presenceDisabledByAdmin', true);
		} else {
			updater.unset('presenceDisabledByAdmin');
		}
	}

	return presenceChanged;
};

const _saveUser = (session?: ClientSession) =>
	async function (userId: IUser['_id'], userData: SaveUserData, options?: SaveUserOptions) {
		const performedBy = await findUserById(userId);

		const oldUserData = userData._id && (await Users.findOneById(userData._id));
		if (oldUserData && isUserFederated(oldUserData)) {
			throw new ClientSafeError('Edit_Federated_User_Not_Allowed', 'Not possible to edit a federated user');
		}

		await validateUserData(userId, userData);

		await callbacks.run('beforeSaveUser', {
			user: userData,
			oldUser: oldUserData,
		});

		let sendPassword = applyRandomPasswordRequest(userData);

		if (!isUpdateUserData(userData)) {
			// TODO audit new users
			return saveNewUser(userData, sendPassword, performedBy);
		}

		if (!oldUserData) {
			throw new ClientSafeError('error-user-not-found', 'User not found', {
				method: 'saveUser',
			});
		}

		options?.auditStore?.setOriginalUser(oldUserData);

		await validateUserEditing(userId, userData);

		// update user
		const updater = Users.getUpdater();

		if (Object.hasOwn(userData, 'username') || Object.hasOwn(userData, 'name')) {
			if (
				!(await saveUserIdentity({
					_id: userData._id,
					username: userData.username,
					name: userData.name,
					updateUsernameInBackground: true,
					updater,
					session,
				}))
			) {
				throw new ClientSafeError('error-could-not-save-identity', 'Could not save user identity', {
					method: 'saveUser',
				});
			}
		}

		const statusText = await getChangedStatusText(oldUserData, userData);

		if (statusText !== undefined) {
			updater.set('statusText', statusText);
		}

		if (userData.email) {
			const shouldSendVerificationEmailToUser = userData.verified !== true;
			await setEmail(userData._id, userData.email, shouldSendVerificationEmailToUser, userData.verified === true, updater);
		}

		if (
			userData.password?.trim() &&
			(await hasPermissionAsync(userId, 'edit-other-user-password')) &&
			passwordPolicy.validate(userData.password)
		) {
			await setPasswordUpdater(updater, userData.password.trim());
		} else {
			sendPassword = false;
		}

		setProfileFields(updater, userData);

		setSipExtension(updater, userData, oldUserData);

		const unset: Record<string, number> = {};

		if (Array.isArray(userData.phones)) {
			if (userData.phones.length === 0) {
				updater.unset('phones');
				delete userData.phones;
				unset.phones = 1;
			} else {
				updater.set('phones', userData.phones);
			}
		}

		setEmailVerification(updater, userData, oldUserData);

		const presenceChanged = setPresenceDisabledByAdmin(updater, userData, oldUserData);

		const deniedByAdmin =
			userData.statusVisibilityDeniedByAdmin !== undefined
				? await resolveUsersByUsernames(
						(userData.statusVisibilityDeniedByAdmin ?? []).filter((username) => username !== oldUserData?.username),
					)
				: undefined;

		const storedDeniedByAdmin = oldUserData?.statusVisibilityDeniedByAdmin ?? [];
		const deniedByAdminChanged =
			deniedByAdmin !== undefined &&
			(deniedByAdmin.ids.length !== storedDeniedByAdmin.length || deniedByAdmin.ids.some((id) => !storedDeniedByAdmin.includes(id)));

		if (deniedByAdminChanged) {
			if (deniedByAdmin.ids.length) {
				updater.set('statusVisibilityDeniedByAdmin', deniedByAdmin.ids);
			} else {
				updater.unset('statusVisibilityDeniedByAdmin');
			}
		}

		if (userData.customFields) {
			await saveCustomFields(userData._id, userData.customFields, { _updater: updater, session });
		}

		if (updater.hasChanges()) {
			await Users.updateFromUpdater({ _id: userData._id }, updater, { session });
		}

		await onceTransactionCommitedSuccessfully(async () => {
			if (presenceChanged || deniedByAdminChanged) {
				await StatusVisibility.invalidate([userData._id], { allViewers: presenceChanged }).catch(() => undefined);
			}

			if (statusText !== undefined) {
				if (presenceChanged) {
					await StatusVisibility.refresh([userData._id]);
				}

				if (!(await StatusVisibility.isPresenceDisabledFor(userData._id))) {
					const ownStatus = getOwnStatus(oldUserData);

					if (ownStatus === UserStatus.ONLINE && !statusText) {
						await Presence.clearActiveState(userData._id);
					} else {
						await Presence.setStatus(userData._id, ownStatus, statusText);
					}
				}
			}

			if (session && options?.auditStore) {
				// setting this inside here to avoid moving `executeSetUserActiveStatus` from the endpoint fn
				// updater will be commited by this point, so it won't affect the external user activation/deactivation
				if (userData.active !== undefined) {
					updater.set('active', userData.active);
				}
				if (userData.username && userData.username !== oldUserData.username) {
					updater.set('username', userData.username);
				}
				if (updater.hasChanges()) {
					options.auditStore.setUpdateFilter(updater.getRawUpdateFilter());
					void options.auditStore.commitAuditEvent();
				}
			}

			// App IPostUserUpdated event hook
			// We need to pass the session here to ensure this record is fetched
			// with the uncommited transaction data.
			const userUpdated = await Users.findOneById(userData._id);

			await callbacks.run('afterSaveUser', {
				user: userUpdated,
				oldUser: oldUserData,
			});

			await Apps.self?.triggerEvent(AppEvents.IPostUserUpdated, {
				user: userUpdated,
				previousUser: oldUserData,
				performedBy,
			});

			if (sendPassword) {
				await sendPasswordEmail(userData);
			}

			if (typeof userData.verified === 'boolean') {
				delete userData.verified;
			}

			const { statusVisibilityDeniedByAdmin: _adminOnly, statusText: _presenceOwned, ...notifiableUserData } = userData;

			void notifyOnUserChange({
				clientAction: 'updated',
				id: userData._id,
				diff: {
					...notifiableUserData,
					emails: userUpdated?.emails,
				},
				unset,
			});
		}, session);

		return true;
	};

export const saveUser = (() => {
	if (!process.env.DEBUG_DISABLE_USER_AUDIT) {
		return wrapInSessionTransaction(_saveUser);
	}

	if (isBroken) {
		throw new Error('DEBUG_DISABLE_USER_AUDIT flag is deprecated and should be removed');
	}
	const saveUserNoSession = _saveUser();
	return function saveUser(userId: IUser['_id'], userData: SaveUserData, _options?: any) {
		return saveUserNoSession(userId, userData);
	};
})();
