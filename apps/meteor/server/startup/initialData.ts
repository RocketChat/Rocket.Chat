import { hashPassword } from '@rocket.chat/account-utils';
import { ClientSafeError } from '@rocket.chat/core-services';
import { UserStatus, type IUser } from '@rocket.chat/core-typings';
import { Settings, Rooms, Users } from '@rocket.chat/models';
import { validateEmail } from '@rocket.chat/tools';
import colors from 'colors/safe';
import { Meteor } from 'meteor/meteor';

import { addCallHistoryTestData } from './callHistoryTestData';
import { countUsersInRole } from '../lib/authorization/countUsersInRole';
import { FileUpload } from '../lib/media/file-upload';
import { notifyOnSettingChangedById } from '../lib/notifyListener';
import { readPrivateAsset } from '../lib/privateAssets';
import { addUserRolesAsync } from '../lib/roles/addUserRoles';
import { addUserToDefaultChannels } from '../lib/rooms/addUserToDefaultChannels';
import { checkUsernameAvailability } from '../lib/users/checkUsernameAvailability';
import { settings } from '../settings';

export async function insertAdminUserFromEnv() {
	if (process.env.ADMIN_PASS) {
		if ((await countUsersInRole('admin')) === 0) {
			const adminUser: Partial<IUser> = {
				name: process.env.ADMIN_NAME || 'Administrator',
				username: 'admin',
				status: UserStatus.OFFLINE,
				statusDefault: UserStatus.ONLINE,
				utcOffset: 0,
				active: true,
				type: 'user',
			};

			console.log(colors.green(`Name: ${adminUser.name}`));

			if (process.env.ADMIN_EMAIL) {
				if (validateEmail(process.env.ADMIN_EMAIL)) {
					if (!(await Users.findOneByEmailAddress(process.env.ADMIN_EMAIL))) {
						adminUser.emails = [
							{
								address: process.env.ADMIN_EMAIL,
								verified: process.env.ADMIN_EMAIL_VERIFIED === 'true',
							},
						];

						console.log(colors.green(`Email: ${process.env.ADMIN_EMAIL}`));
					} else {
						console.log(colors.red('Email provided already exists; Ignoring environment variables ADMIN_EMAIL'));
					}
				} else {
					console.log(colors.red('Email provided is invalid; Ignoring environment variables ADMIN_EMAIL'));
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
							colors.red('Username provided already exists or is blocked from usage; Ignoring environment variables ADMIN_USERNAME'),
						);
					}
				} else {
					console.log(colors.red('Username provided is invalid; Ignoring environment variables ADMIN_USERNAME'));
				}
			}

			console.log(colors.green(`Username: ${adminUser.username}`));

			const { insertedId: userId } = await Users.create(adminUser);

			await Users.setPasswordHash(userId, await hashPassword(process.env.ADMIN_PASS));

			await addUserRolesAsync(userId, ['admin']);
		} else {
			console.log(colors.red('Users with admin role already exist; Ignoring environment variables ADMIN_PASS'));
		}
	}
}

export const insertInitialData = async (): Promise<void> => {
	const dynamicImport = {
		'dynamic-import': {
			useLocationOrigin: true,
		},
	};

	if (!Meteor.settings) {
		Meteor.settings = {
			public: {
				packages: {
					'dynamic-import': dynamicImport,
				},
			},
		};
	}

	if (!Meteor.settings.public) {
		Meteor.settings.public = {
			packages: {
				'dynamic-import': dynamicImport,
			},
		};
	}

	if (!Meteor.settings.public.packages) {
		Meteor.settings.public.packages = dynamicImport;
	}

	Meteor.settings.public.packages['dynamic-import'] = dynamicImport['dynamic-import'];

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
				console.log(colors.red('No _id provided; Ignoring environment variable INITIAL_USER'));
			} else if (!(await Users.findOneById(initialUser._id))) {
				console.log(colors.green('Inserting initial user:'));
				console.log(colors.green(JSON.stringify(initialUser, null, 2)));
				await Users.create(initialUser);

				await addUserToDefaultChannels(initialUser, true);
			}
		} catch (e) {
			console.log(colors.red('Error processing environment variable INITIAL_USER'), e);
		}
	}

	if ((await countUsersInRole('admin')) === 0) {
		const oldestUser = await Users.getOldest({ projection: { _id: 1, username: 1, name: 1 } });

		if (oldestUser) {
			await addUserRolesAsync(oldestUser._id, ['admin']);
			console.log(`No admins are found. Set ${oldestUser.username || oldestUser.name} as admin for being the oldest user`);
		}
	}

	if ((await countUsersInRole('admin')) !== 0) {
		if (settings.get('Show_Setup_Wizard') === 'pending') {
			console.log('Setting Setup Wizard to "in_progress" because, at least, one admin was found');

			if ((await Settings.updateValueById('Show_Setup_Wizard', 'in_progress')).modifiedCount) {
				void notifyOnSettingChangedById('Show_Setup_Wizard');
			}
		}
	}

	await Users.removeById('rocketchat.internal.admin.test');

	if (process.env.TEST_MODE === 'true' || process.env.TEST_MODE === 'api') {
		console.log(colors.green('Inserting admin test user:'));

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

		console.log(colors.green(`Name: ${adminUser.name}`));
		console.log(colors.green(`Email: ${adminEmail}`));
		console.log(colors.green(`Username: ${adminUsername}`));
		console.log(colors.green(`Password: ${adminUser._id}`));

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
