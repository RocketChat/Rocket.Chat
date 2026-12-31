import { faker } from '@faker-js/faker';

import { expect, type BaseTest } from './test';

/** Creates an enabled outgoing webhook that fires on messages sent in `channel`, and returns its id. */
export async function createOutgoingWebhook(api: BaseTest['api'], channel: string): Promise<string> {
	const response = await api.post('/integrations.create', {
		type: 'webhook-outgoing',
		name: faker.string.uuid(),
		enabled: true,
		event: 'sendMessage',
		channel: `#${channel}`,
		urls: ['http://localhost:3000/outgoing-webhook'],
		username: 'rocket.cat',
		scriptEnabled: false,
	});
	expect(response.status()).toBe(200);

	return (await response.json()).integration._id;
}

export async function deleteOutgoingWebhook(api: BaseTest['api'], integrationId: string): Promise<void> {
	await api.post('/integrations.remove', { type: 'webhook-outgoing', integrationId });
}
