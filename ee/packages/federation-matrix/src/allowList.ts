import { Settings } from '@rocket.chat/core-services';
import mem from 'mem';

const readAllowList = async (): Promise<string[] | null> => {
	const allowListSetting = await Settings.get<string>('Federation_Service_Allow_List');
	return allowListSetting
		? allowListSetting
				.split(',')
				.map((d) => d.trim().toLowerCase())
				.filter(Boolean)
		: null;
};

/** The homeservers this server federates with, lower-cased; none when every homeserver may federate. */
// cache for 60 seconds
export const getAllowList = mem(readAllowList, { maxAge: 60000 });

const isDomainInAllowList = (allowList: string[] | null, domain: string): boolean =>
	!allowList?.length || allowList.includes(domain.toLowerCase());

/** Whether this server federates with `domain`: an empty allow list lets every homeserver in. */
export async function isFederationDomainAllowed(domain: string): Promise<boolean> {
	return isDomainInAllowList(await getAllowList(), domain);
}

/** The domains among `domains` this server does not federate with, by the allow list as it is now rather than as last cached. */
export async function findDisallowedDomains(domains: string[]): Promise<string[]> {
	const allowList = await readAllowList();
	return domains.filter((domain) => !isDomainInAllowList(allowList, domain));
}
