import { getURLWithoutSettings } from '../../../lib/getURL';
import { settings } from '../../settings';
import { getRootUrlPathPrefix } from '../rootUrl';

export const getURL = function (
	path: string,
	params: {
		cdn?: boolean;
		full?: boolean;
		cloud?: boolean;
		cloud_route?: string;
		cloud_params?: Record<string, string>;
	} = {},
	cloudDeepLinkUrl?: string,
): string {
	const cdnPrefix = settings.get<string>('CDN_PREFIX') || '';
	const siteUrl = settings.get<string>('Site_Url') || '';

	return getURLWithoutSettings(path, params, cdnPrefix, siteUrl, getRootUrlPathPrefix(), cloudDeepLinkUrl);
};

export const getWorkspaceURL = (path = ''): string => getURL(path, { full: true, cdn: false });
