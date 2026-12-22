import { License } from '@rocket.chat/license';
import { serverFetch as fetch } from '@rocket.chat/server-fetch';

import { settings } from '../../settings';
import { SystemLogger } from '../logger/system';
import { getRedirectUri } from './getRedirectUri';
import { CloudWorkspaceAccessTokenError, isCloudConnectionError } from './getWorkspaceAccessToken';
import { workspaceScopes } from './oauthScopes';
import { removeWorkspaceRegistrationInfo } from './removeWorkspaceRegistrationInfo';
import { retrieveRegistrationStatus } from './retrieveRegistrationStatus';

type WorkspaceAccessTokenWithScope = {
	token: string;
	expiresAt: Date;
	scope: string;
};

type GetWorkspaceAccessTokenWithScopeParams = {
	scope?: string;
	throwOnError?: boolean;
	ignoreOfflineLicense?: boolean;
};

export async function getWorkspaceAccessTokenWithScope({
	scope = '',
	throwOnError = false,
	ignoreOfflineLicense = false,
}: GetWorkspaceAccessTokenWithScopeParams): Promise<WorkspaceAccessTokenWithScope> {
	const { workspaceRegistered } = await retrieveRegistrationStatus();

	const tokenResponse = { token: '', expiresAt: new Date(), scope: '' };

	if (!workspaceRegistered) {
		return tokenResponse;
	}

	if (License.hasOfflineLicense() && !ignoreOfflineLicense) {
		return tokenResponse;
	}

	const client_id = settings.get<string>('Cloud_Workspace_Client_Id');
	if (!client_id) {
		return tokenResponse;
	}

	if (scope === '') {
		scope = workspaceScopes.join(' ');
	}

	const client_secret = settings.get<string>('Cloud_Workspace_Client_Secret');
	const redirectUri = getRedirectUri();

	let payload;
	try {
		const body = new URLSearchParams();
		body.append('client_id', client_id);
		body.append('client_secret', client_secret);
		body.append('scope', scope);
		body.append('grant_type', 'client_credentials');
		body.append('redirect_uri', redirectUri);

		const cloudUrl = settings.get<string>('Cloud_Url');
		const response = await fetch(`${cloudUrl}/api/oauth/token`, {
			headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
			method: 'POST',
			body,
			// SECURITY: the URL is a default hardcoded value or an envvar/setting set by an admin. It's safe to disable this check.
			ignoreSsrfValidation: true,
			timeout: 5000,
		});

		payload = await response.json();

		if (response.status >= 400) {
			if (payload.error === 'oauth_invalid_client_credentials') {
				throw new CloudWorkspaceAccessTokenError();
			}
		}

		const expiresAt = new Date();
		expiresAt.setSeconds(expiresAt.getSeconds() + payload.expires_in);

		return {
			token: payload.access_token,
			expiresAt,
			scope: payload.scope,
		};
	} catch (err: any) {
		if (err instanceof CloudWorkspaceAccessTokenError) {
			SystemLogger.error('Server has been unregistered from cloud');
			void removeWorkspaceRegistrationInfo();
			if (throwOnError) {
				throw err;
			}
		}
		// A caller that reaches past an offline license needs to tell an unreachable cloud apart from a refusal.
		if (ignoreOfflineLicense && isCloudConnectionError(err)) {
			throw err;
		}
	}
	return tokenResponse;
}
