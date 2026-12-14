import { Settings } from '@rocket.chat/models';

export async function getNextVisitorUsername(): Promise<string> {
	const livechatCount = await Settings.incrementValueById('Livechat_guest_count', 1, { returnDocument: 'after' });

	if (typeof livechatCount?.value !== 'number') {
		throw new Error("Can't find Livechat_guest_count setting");
	}

	return `guest-${livechatCount.value}`;
}
