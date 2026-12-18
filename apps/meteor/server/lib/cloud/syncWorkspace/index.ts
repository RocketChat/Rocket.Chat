import { License } from '@rocket.chat/license';

import { CloudWorkspaceRegistrationError } from '../../../../lib/errors/CloudWorkspaceRegistrationError';
import { SystemLogger } from '../../logger/system';
import {
	CloudWorkspaceAccessTokenEmptyError,
	CloudWorkspaceAccessTokenError,
	isAbortError,
	renewWorkspaceAccessToken,
} from '../getWorkspaceAccessToken';
import { retrieveRegistrationStatus } from '../retrieveRegistrationStatus';
import { getCachedSupportedVersionsToken } from '../supportedVersionsToken/supportedVersionsToken';
import { announcementSync } from './announcementSync';
import { legacySyncWorkspace } from './legacySyncWorkspace';
import { syncCloudData } from './syncCloudData';

export async function syncWorkspace({ forceManualSync = false } = {}) {
	if (!forceManualSync && License.hasOfflineLicense()) {
		SystemLogger.debug({ msg: 'Skipping cloud sync: workspace has an offline license', function: 'syncWorkspace' });
		await getCachedSupportedVersionsToken.reset();
		return;
	}

	try {
		const { workspaceRegistered } = await retrieveRegistrationStatus();
		if (!workspaceRegistered) {
			throw new CloudWorkspaceRegistrationError('Workspace is not registered');
		}

		const token = await renewWorkspaceAccessToken();
		if (!token) {
			throw new CloudWorkspaceAccessTokenEmptyError();
		}

		await announcementSync(token);
		await syncCloudData(token);
	} catch (err) {
		if (err instanceof CloudWorkspaceRegistrationError || err instanceof CloudWorkspaceAccessTokenError) {
			SystemLogger.info('Workspace does not have a valid access token, sync aborted');
			return;
		}

		if (!(err instanceof CloudWorkspaceAccessTokenEmptyError) && !isAbortError(err)) {
			SystemLogger.error({ msg: 'Error during workspace sync', err });
		}

		SystemLogger.info({ msg: 'Falling back to legacy sync', function: 'syncCloudData' });

		try {
			await legacySyncWorkspace();
		} catch (err) {
			if (err instanceof CloudWorkspaceRegistrationError || err instanceof CloudWorkspaceAccessTokenError) {
				return;
			}

			if (!(err instanceof CloudWorkspaceAccessTokenEmptyError) && !isAbortError(err)) {
				SystemLogger.error({ msg: 'Error during fallback workspace sync', err });
			}

			throw err;
		}
	} finally {
		await getCachedSupportedVersionsToken.reset();
	}
}
