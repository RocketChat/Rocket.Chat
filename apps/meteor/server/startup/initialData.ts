import { styleText } from 'node:util';

import { hashPassword } from '@rocket.chat/accounts';
import { Authorization, ClientSafeError } from '@rocket.chat/core-services';
import { UserStatus, type IUser } from '@rocket.chat/core-typings';
import { Settings, Rooms, Users } from '@rocket.chat/models';
import { validateEmail } from '@rocket.chat/tools';

import { FileUpload } from '../lib/media/file-upload';
import { notifyOnSettingChangedById } from '../lib/notifyListener';
import { readPrivateAsset } from '../lib/privateAssets';
import { addUserRolesAsync } from '../lib/roles/addUserRoles';
import { addUserToDefaultChannels } from '../lib/rooms/addUserToDefaultChannels';
import { checkUsernameAvailability } from '../lib/users/checkUsernameAvailability';
import { settings } from '../settings';
import { addCallHistoryTestData } from './callHistoryTestData';

export async function insertAdminUserFromEnv() {
	if (process.env.ADMIN_PASS) {
		if ((await Authorization.countUsersInRole('admin')) === 0) {
			const adminUser: Partial<IUser> = {
				name: process.env.ADMIN_NAME || 'Administrator',
				username: 'admin',
				status: UserStatus.OFFLINE,
				statusDefault: UserStatus.ONLINE,
				utcOffset: 0,
				active: true,
				type: 'user',
			};

			console.log(styleText('green', `Name: ${adminUser.name}`));

			if (process.env.ADMIN_EMAIL) {
				if (validateEmail(process.env.ADMIN_EMAIL)) {
					if (!(await Users.findOneByEmailAddress(process.env.ADMIN_EMAIL))) {
						adminUser.emails = [
							{
								address: process.env.ADMIN_EMAIL,
								verified: process.env.ADMIN_EMAIL_VERIFIED === 'true',
							},
						];

						console.log(styleText('green', `Email: ${process.env.ADMIN_EMAIL}`));
					} else {
						console.log(styleText('red', 'Email provided already exists; Ignoring environment variables ADMIN_EMAIL'));
					}
				} else {
					console.log(styleText('red', 'Email provided is invalid; Ignoring environment variables ADMIN_EMAIL'));
				}
			}

			if (process.env.ADMIN_USERNAME) {
				let nameValidation;

				try {
					nameValidation = new RegExp(`^${settings.get<string>('UTF8_User_Names_Validation')}$`);
				} catch (error) {
					nameValidation = new RegExp('^[0-9a-zA-Z-_.]+$');
				}

				if (nameValidation.test(process.env.ADMIN_USERNAME)) {
					try {
						await checkUsernameAvailability(process.env.ADMIN_USERNAME);
						adminUser.username = process.env.ADMIN_USERNAME;
					} catch (error) {
						console.log(
							styleText('red', 'Username provided already exists or is blocked from usage; Ignoring environment variables ADMIN_USERNAME'),
						);
					}
				} else {
					console.log(styleText('red', 'Username provided is invalid; Ignoring environment variables ADMIN_USERNAME'));
				}
			}

			console.log(styleText('green', `Username: ${adminUser.username}`));

			const { insertedId: userId } = await Users.create(adminUser);

			await Users.setPasswordHash(userId, await hashPassword(process.env.ADMIN_PASS));

			await addUserRolesAsync(userId, ['admin']);
		} else {
			console.log(styleText('red', 'Users with admin role already exist; Ignoring environment variables ADMIN_PASS'));
		}
	}
}

export const insertInitialData = async (): Promise<void> => {
	if (!settings.get('Initial_Channel_Created')) {
		if (!(await Rooms.findOneById('GENERAL', { projection: { _id: 1 } }))) {
			await Rooms.createWithIdTypeAndNameIfNotExists('GENERAL', 'c', 'general', { default: true });
		}

		if ((await Settings.updateValueById('Initial_Channel_Created', true)).modifiedCount) {
			void notifyOnSettingChangedById('Initial_Channel_Created');
		}
	}

	try {
		const createdRocketCat =
			!(await Users.findOneById('rocket.cat', { projection: { _id: 1 } })) &&
			(
				await Users.createIfNotExists({
					_id: 'rocket.cat',
					name: 'Rocket.Cat',
					username: 'rocket.cat',
					status: UserStatus.ONLINE,
					statusDefault: UserStatus.ONLINE,
					utcOffset: 0,
					active: true,
					type: 'bot',
				})
			).upsertedCount > 0;

		if (createdRocketCat) {
			await addUserRolesAsync('rocket.cat', ['bot']);

			const buffer = await readPrivateAsset('avatars/rocketcat.png');

			const fileStore = FileUpload.getStore('Avatars');
			await fileStore.deleteByName('rocket.cat');

			const file = {
				userId: 'rocket.cat',
				type: 'image/png',
				size: buffer.length,
			};

			const upload = await fileStore.insert(file, buffer);
			await Users.setAvatarData('rocket.cat', 'local', upload.etag);
		}
	} catch (error) {
		console.log(
			'Error creating default `rocket.cat` user, if you created a user with this username please remove it and restart the server',
		);
		throw error;
	}

	await insertAdminUserFromEnv();

	if (typeof process.env.INITIAL_USER === 'string' && process.env.INITIAL_USER.length > 0) {
		try {
			const initialUser = JSON.parse(process.env.INITIAL_USER);

			if (!initialUser._id) {
				console.log(styleText('red', 'No _id provided; Ignoring environment variable INITIAL_USER'));
			} else if (!(await Users.findOneById(initialUser._id))) {
				console.log(styleText('green', 'Inserting initial user:'));
				console.log(styleText('green', JSON.stringify(initialUser, null, 2)));
				await Users.create(initialUser);

				await addUserToDefaultChannels(initialUser, true);
			}
		} catch (e) {
			console.log(styleText('red', 'Error processing environment variable INITIAL_USER'), e);
		}
	}

	if ((await Authorization.countUsersInRole('admin')) === 0) {
		const oldestUser = await Users.getOldest({ projection: { _id: 1, username: 1, name: 1 } });

		if (oldestUser) {
			await addUserRolesAsync(oldestUser._id, ['admin']);
			console.log(`No admins are found. Set ${oldestUser.username || oldestUser.name} as admin for being the oldest user`);
		}
	}

	if ((await Authorization.countUsersInRole('admin')) !== 0) {
		if (settings.get('Show_Setup_Wizard') === 'pending') {
			console.log('Setting Setup Wizard to "in_progress" because, at least, one admin was found');

			if ((await Settings.updateValueById('Show_Setup_Wizard', 'in_progress')).modifiedCount) {
				void notifyOnSettingChangedById('Show_Setup_Wizard');
			}
		}
	}

	await Users.removeById('rocketchat.internal.admin.test');

	if (process.env.TEST_MODE === 'true' || process.env.TEST_MODE === 'api') {
		console.log(styleText('green', 'Inserting admin test user:'));

		const adminUsername = 'rocketchat.internal.admin.test';
		const adminEmail = 'rocketchat.internal.admin.test@rocket.chat';

		const adminUser: Omit<IUser, 'createdAt' | 'roles' | '_updatedAt'> = {
			_id: 'rocketchat.internal.admin.test',
			name: 'RocketChat Internal Admin Test',
			username: adminUsername,
			emails: [
				{
					address: adminEmail,
					verified: true,
				},
			],
			status: UserStatus.OFFLINE,
			statusDefault: UserStatus.ONLINE,
			utcOffset: 0,
			active: true,
			type: 'user',
		};

		console.log(styleText('green', `Name: ${adminUser.name}`));
		console.log(styleText('green', `Email: ${adminEmail}`));
		console.log(styleText('green', `Username: ${adminUsername}`));
		console.log(styleText('green', `Password: ${adminUser._id}`));

		if (await Users.findOneByEmailAddress(adminEmail)) {
			throw new ClientSafeError(`Email ${adminEmail} already exists`, "Rocket.Chat can't run in test mode");
		}

		if (!(await checkUsernameAvailability(adminUsername))) {
			throw new ClientSafeError(`Username ${adminUsername} already exists`, "Rocket.Chat can't run in test mode");
		}

		await Users.create(adminUser);

		await Users.setPasswordHash(adminUser._id, await hashPassword(adminUser._id));

		await addUserRolesAsync(adminUser._id, ['admin']);

		if (settings.get('Show_Setup_Wizard') === 'pending') {
			if ((await Settings.updateValueById('Show_Setup_Wizard', 'in_progress')).modifiedCount) {
				void notifyOnSettingChangedById('Show_Setup_Wizard');
			}
		}

		await addUserToDefaultChannels(adminUser as IUser, true);

		// Create sample call history for API tests
		return addCallHistoryTestData('rocketchat.internal.admin.test', 'rocket.cat');
	}
};
