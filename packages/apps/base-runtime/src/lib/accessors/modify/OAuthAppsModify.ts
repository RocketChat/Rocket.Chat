import type { IOAuthAppParams } from '@rocket.chat/apps-engine/definition/accessors/IOAuthApp';
import type { IOAuthAppsModify } from '@rocket.chat/apps-engine/definition/accessors/IOAuthAppsModify';

import type { HostClient } from '../../host';

export class OAuthAppsModify implements IOAuthAppsModify {
	constructor(private readonly host: HostClient) {}

	public async createOAuthApp(oAuthApp: IOAuthAppParams): Promise<string> {
		return this.host.request('oauthApps.create', { oAuthApp }) as Promise<string>;
	}

	public async updateOAuthApp(oAuthApp: IOAuthAppParams, id: string): Promise<void> {
		await this.host.request('oauthApps.update', { oAuthApp, id });
	}

	public async deleteOAuthApp(id: string): Promise<void> {
		await this.host.request('oauthApps.delete', { id });
	}
}
