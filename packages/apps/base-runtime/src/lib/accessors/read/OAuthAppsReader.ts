import type { IOAuthApp } from '@rocket.chat/apps-engine/definition/accessors/IOAuthApp';
import type { IOAuthAppsReader } from '@rocket.chat/apps-engine/definition/accessors/IOAuthAppsReader';

import type { HostClient } from '../../host';

export class OAuthAppsReader implements IOAuthAppsReader {
	constructor(private readonly host: HostClient) {}

	public async getOAuthAppById(id: string): Promise<IOAuthApp> {
		return this.host.request('oauthApps.getById', { id }) as Promise<IOAuthApp>;
	}

	public async getOAuthAppByName(name: string): Promise<Array<IOAuthApp>> {
		return this.host.request('oauthApps.getByName', { name }) as Promise<Array<IOAuthApp>>;
	}
}
