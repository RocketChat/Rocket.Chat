import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import type { AutoUpdateRecord } from '@rocket.chat/core-services';

import { Info } from '../../../rocketchat.info';
import { resolvePrivateAsset } from '../privateAssets';

const readManifest = (): string => {
	try {
		return readFileSync(resolvePrivateAsset('vite-manifest.json'), 'utf8');
	} catch {
		return '';
	}
};

/**
 * The build of the web client this server serves, named by `AUTOUPDATE_VERSION` or else by the client's manifest and the
 * server's release; a page running another build is offered a reload.
 */
export const getClientVersion = (): AutoUpdateRecord => {
	const version =
		process.env.AUTOUPDATE_VERSION ||
		createHash('sha1').update(readManifest()).update(Info.version).update(String(Info.commit?.hash)).digest('hex');
	return { _id: 'web.browser', version, versionRefreshable: version, versionNonRefreshable: version };
};
