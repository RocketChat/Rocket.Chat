import { settings } from '../../settings';
import { SystemLogger } from '../logger/system';
import { readPrivateAssetText } from '../privateAssets';
import { getRootUrlPathPrefix } from '../rootUrl';
import type { ViteManifest } from './clientEntryTags';
import { getClientEntryTags } from './clientEntryTags';
import { injectIntoHead } from './inject';

// The web client is built by Vite; the page the server renders loads it through these tags.
const MANIFEST = 'vite-manifest.json';

// The bundle gets the prefix Meteor gives the JS and CSS of its own bundle.
const getBundlePrefix = (): string => {
	const cdnPrefix = settings.get<string>('CDN_PREFIX')?.trim();
	const cdnJsCssPrefix = settings.get<string>('CDN_JSCSS_PREFIX')?.trim();
	const cdnForAll = settings.get<boolean>('CDN_PREFIX_ALL');

	if (cdnPrefix && cdnForAll) {
		return cdnPrefix;
	}

	if (cdnJsCssPrefix && !cdnForAll) {
		return cdnJsCssPrefix;
	}

	return getRootUrlPathPrefix();
};

const readManifest = async (): Promise<ViteManifest | undefined> => {
	try {
		const manifest = await readPrivateAssetText(MANIFEST);
		if (!manifest) {
			throw new Error('Empty manifest');
		}
		return JSON.parse(manifest) as ViteManifest;
	} catch (err) {
		// In development the Vite dev server puts the client into the page itself.
		if (process.env.NODE_ENV === 'production') {
			SystemLogger.error({ msg: 'The web client build is missing; the page will not load the client', manifest: MANIFEST, err });
		}
		return undefined;
	}
};

const manifest = await readManifest();
if (manifest) {
	settings.watchMultiple(['CDN_PREFIX', 'CDN_PREFIX_ALL', 'CDN_JSCSS_PREFIX'], () => {
		const prefix = getBundlePrefix();
		injectIntoHead('client-entry', (page) => getClientEntryTags(manifest, page, prefix));
	});
}
