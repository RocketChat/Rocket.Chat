import { License } from '@rocket.chat/license';

import { CloudOfflineLicenseError } from '../../../../lib/errors/CloudOfflineLicenseError';
import { CloudWorkspaceRegistrationError } from '../../../../lib/errors/CloudWorkspaceRegistrationError';
import { SystemLogger } from '../../logger/system';
import {
	CloudWorkspaceAccessTokenEmptyError,
	CloudWorkspaceAccessTokenError,
	isAbortError,
	isCloudConnectionError,
} from '../getWorkspaceAccessToken';
import { getCachedSupportedVersionsToken } from '../supportedVersionsToken/supportedVersionsToken';
import { announcementSync } from './announcementSync';
import { legacySyncWorkspace } from './legacySyncWorkspace';
import { syncCloudData } from './syncCloudData';

/**
 * Syncs a workspace with an offline license on an admin's request, in case it can reach the cloud after all.
 * @throws {CloudOfflineLicenseError} - If the cloud cannot be reached
 */
async function syncOfflineWorkspace() {
	try {
		await syncCloudData({ ignoreOfflineLicense: true });
	} catch (err) {
		if (isCloudConnectionError(err)) {
			throw new CloudOfflineLicenseError('Rocket.Chat Cloud cannot be reached and the workspace has an offline license');
		}
		throw err;
	} finally {
		await getCachedSupportedVersionsToken.reset();
	}
}

/**
 * Syncs the workspace with the cloud
 * @param ignoreOfflineLicense - Try the sync even with an offline license; only for syncs an admin asks for
 * @returns {Promise<void>}
 * @throws {Error} - If there is an unexpected error during sync like a network error
 */
export async function syncWorkspace({ ignoreOfflineLicense = false }: { ignoreOfflineLicense?: boolean } = {}) {
	if (License.hasOfflineLicense()) {
		if (ignoreOfflineLicense) {
			return syncOfflineWorkspace();
		}
		SystemLogger.debug({ msg: 'Skipping cloud sync: workspace has an offline license', function: 'syncWorkspace' });
		await getCachedSupportedVersionsToken.reset();
		return;
	}

	try {
		await announcementSync();
		await syncCloudData();
	} catch (err) {
		switch (true) {
			case err instanceof CloudWorkspaceRegistrationError:
			case err instanceof CloudWorkspaceAccessTokenError: {
				// There is no access token, so we can't sync
				SystemLogger.info('Workspace does not have a valid access token, sync aborted');
				break;
			}
			default: {
				if (!(err instanceof CloudWorkspaceAccessTokenEmptyError) && !isAbortError(err)) {
					SystemLogger.error({ msg: 'Error during workspace sync', err });
				}
				SystemLogger.info({
					msg: 'Falling back to legacy sync',
					function: 'syncCloudData',
				});
				try {
					await legacySyncWorkspace();
				} catch (err) {
					switch (true) {
						case err instanceof CloudWorkspaceRegistrationError:
						case err instanceof CloudWorkspaceAccessTokenError: {
							// There is no access token, so we can't sync
							break;
						}
						default: {
							if (!(err instanceof CloudWorkspaceAccessTokenEmptyError) && !isAbortError(err)) {
								SystemLogger.error({ msg: 'Error during fallback workspace sync', err });
							}
							throw err;
						}
					}
				}
			}
		}
	} finally {
		await getCachedSupportedVersionsToken.reset();
	}
}
