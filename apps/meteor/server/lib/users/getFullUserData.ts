import type { IUser, IUserEmail } from '@rocket.chat/core-typings';
import { Logger } from '@rocket.chat/logger';
import { Users } from '@rocket.chat/models';

import { settings } from '../../settings';
import { hasPermissionAsync } from '../authorization/hasPermission';
import { getUsersHiddenFrom, redactHiddenUser } from '../statusVisibility/hiddenUsers';
import { resolveUsersByIds } from '../statusVisibility/resolveUsers';
import { isAdminHidingAllowed, isUserHidingAllowed } from '../statusVisibility/settings';

const logger = new Logger('getFullUserData');

export const defaultFields = {
	name: 1,
	username: 1,
	nickname: 1,
	status: 1,
	utcOffset: 1,
	type: 1,
	active: 1,
	bio: 1,
	reason: 1,
	statusText: 1,
	statusSource: 1,
	statusExpiresAt: 1,
	avatarETag: 1,
	federated: 1,
	statusLivechat: 1,
	abacAttributes: 1,
	sipExtension: 1,
} as const;

export const fullFields = {
	emails: 1,
	phones: 1,
	statusConnection: 1,
	presenceDisabledByAdmin: 1,
	bio: 1,
	createdAt: 1,
	lastLogin: 1,
	requirePasswordChange: 1,
	requirePasswordChangeReason: 1,
	roles: 1,
	importIds: 1,
} as const;

let publicCustomFields: Record<string, 0 | 1> = {};
let customFields: Record<string, 0 | 1> = {};

settings.watch<string>('Accounts_CustomFields', (settingValue) => {
	publicCustomFields = {};
	customFields = {};

	const value = settingValue?.trim();
	if (!value) {
		return;
	}

	try {
		const customFieldsOnServer = JSON.parse(value);
		Object.keys(customFieldsOnServer).forEach((key) => {
			const element = customFieldsOnServer[key];
			if (element.public) {
				publicCustomFields[`customFields.${key}`] = 1;
			}
			customFields[`customFields.${key}`] = 1;
		});
	} catch (e) {
		logger.warn({
			msg: 'The JSON specified for "Accounts_CustomFields" is invalid. The following error was thrown',
			err: e,
		});
	}
});

const getCustomFields = (canViewAllInfo: boolean): Record<string, 0 | 1> => (canViewAllInfo ? customFields : publicCustomFields);

const getFields = (canViewAllInfo: boolean): Record<string, 0 | 1> => ({
	...defaultFields,
	...(canViewAllInfo && fullFields),
	...getCustomFields(canViewAllInfo),
});

const findTargetUser = (type: string, value: string, opts: any) => {
	if (type === 'importId') return Users.findOneByImportId(value, opts);
	if (type === 'email') return Users.findOneByEmailAddress(value, opts);
	if (type === 'sipExtension') return Users.findOneBySipExtension(value, opts);
	return Users.findOneByIdOrUsername(value, opts);
};

const isSearchingForCaller = (
	caller: Pick<IUser, '_id' | 'username' | 'importIds' | 'emails' | 'sipExtension'>,
	userId: string,
	searchValue: string,
	searchType: 'id' | 'username' | 'importId' | 'email' | 'sipExtension',
) =>
	(searchType === 'id' && searchValue === userId) ||
	(searchType === 'username' && searchValue === caller.username) ||
	(searchType === 'importId' && caller.importIds?.includes(searchValue)) ||
	(searchType === 'sipExtension' && caller.sipExtension === searchValue) ||
	(searchType === 'email' &&
		caller.emails?.some((email: IUserEmail) => email.address.trim().toLowerCase() === searchValue.trim().toLowerCase()));

const resolveStatusVisibilityBlockListsToUsernames = async (user: IUser, myself: boolean | undefined) => {
	const ownBlockList =
		myself && isUserHidingAllowed() && user.settings?.preferences ? user.settings.preferences.statusVisibilityDenied : undefined;
	const adminBlockList = user.statusVisibilityDeniedByAdmin;

	if (ownBlockList?.length || adminBlockList?.length) {
		const { ids, usernames } = await resolveUsersByIds([...new Set([...(ownBlockList ?? []), ...(adminBlockList ?? [])])]);
		const usernameById = new Map(ids.map((id, index) => [id, usernames[index]]));
		const toUsernames = (list: string[]) => list.map((id) => usernameById.get(id)).filter((name): name is string => Boolean(name));

		if (ownBlockList?.length && user.settings?.preferences) {
			user.settings.preferences.statusVisibilityDenied = toUsernames(ownBlockList);
		}

		if (adminBlockList?.length) {
			user.statusVisibilityDeniedByAdmin = toUsernames(adminBlockList);
		}
	}
};

export async function getFullUserDataByUniqueSearchTerm(
	userId: string,
	searchValue: string,
	searchType: 'id' | 'username' | 'importId' | 'email' | 'sipExtension',
): Promise<IUser | null> {
	const caller = await Users.findOneById(userId, { projection: { username: 1, importIds: 1, emails: 1, sipExtension: 1 } });

	if (!caller) {
		return null;
	}

	const myself = isSearchingForCaller(caller, userId, searchValue, searchType);

	const canViewFullOtherUserInfo = await hasPermissionAsync(userId, 'view-full-other-user-info');
	const canViewAllInfo = !!myself || canViewFullOtherUserInfo;

	// Only search for importId/email if the user has permission to view them
	if (['importId', 'email'].includes(searchType) && !canViewAllInfo) {
		return null;
	}

	const fields = getFields(canViewAllInfo);

	// When PDP type is not local, Rocket.Chat doesn't manage ABAC attributes, so there's no point in fetching them
	if (settings.get('ABAC_PDP_Type') !== 'local') {
		delete fields.abacAttributes;
	}

	const options = {
		projection: {
			...fields,
			...(canViewFullOtherUserInfo && isAdminHidingAllowed() && { statusVisibilityDeniedByAdmin: 1 }),
			...(myself && {
				services: 1,
				...(isUserHidingAllowed() && { 'settings.preferences.statusVisibilityDenied': 1 }),
			}),
		},
	};

	const user = await findTargetUser(searchType, searchValue, options);

	// `myself` was decided from the search term, and the record found can belong to another user
	if (!user || (myself && user._id !== userId)) {
		return null;
	}

	user.canViewAllInfo = canViewAllInfo;

	if (user?.services?.password) {
		(user.services.password as any) = true;
	}

	delete user?.services?.passwordHistory;
	delete user?.services?.resume;
	delete user?.services?.email;

	await resolveStatusVisibilityBlockListsToUsernames(user, myself);

	if (myself) {
		return user;
	}

	const hidden = await getUsersHiddenFrom(userId);

	return redactHiddenUser(user, hidden);
}
