import { Settings } from '@rocket.chat/models';

import { addMigration } from '../../lib/migrations';

addMigration({
	version: 354,
	name: 'Point the stored Push_test_push action at the push.test endpoint, since the push_test method no longer exists',
	async up() {
		await Settings.updateOne({ _id: 'Push_test_push', value: 'push_test' }, { $set: { value: { method: 'POST', path: '/v1/push.test' } } });
	},
});
