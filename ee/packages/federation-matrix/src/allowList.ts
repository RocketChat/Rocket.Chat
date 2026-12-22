import { Settings } from '@rocket.chat/core-services';
import mem from 'mem';

/** The homeservers this server federates with, lower-cased; none when every homeserver may federate. */
// cache for 60 seconds
export const getAllowList = mem(
	async () => {
		const allowListSetting = await Settings.get<string>('Federation_Service_Allow_List');
		return allowListSetting
			? allowListSetting
					.split(',')
					.map((d) => d.trim().toLowerCase())
					.filter(Boolean)
			: null;
	},
	{ maxAge: 60000 },
);

/** Whether this server federates with `domain`: an empty allow list lets every homeserver in. */
export async function isFederationDomainAllowed(domain: string): Promise<boolean> {
	const allowList = await getAllowList();
	return !allowList?.length || allowList.includes(domain.toLowerCase());
}
