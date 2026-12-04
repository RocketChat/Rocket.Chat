import { Users } from '@rocket.chat/models';

import { addMigration } from '../../lib/migrations';

addMigration({
	version: 352,
	name: "Migrate deprecated IUser 'phone' field into 'phones'",
	async up() {
		await Users.updateManyWithoutTimestamp({ phone: { $nin: ['', null] } }, [
			{ $set: { phones: [{ number: '$phone' }] } },
			{ $unset: 'phone' },
		]);
		await Users.updateManyWithoutTimestamp({ phone: { $exists: true } }, { $unset: { phone: 1 } });
	},
});
