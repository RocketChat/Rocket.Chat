import { Settings } from '@rocket.chat/models';

import { addMigration } from '../../lib/migrations';

addMigration({
	version: 355,
	name: 'Remove the subscription tracing settings',
	async up() {
		await Settings.deleteMany({ _id: { $in: ['Log_Trace_Subscriptions', 'Log_Trace_Subscriptions_Filter'] } });
	},
});
