import type { ICloudWorkspaceRead } from '@rocket.chat/apps-engine/definition/accessors/ICloudWorkspaceRead';
import type { IWorkspaceToken } from '@rocket.chat/apps-engine/definition/cloud/IWorkspaceToken';

import type { HostClient } from '../../host';

export class CloudWorkspaceRead implements ICloudWorkspaceRead {
	constructor(private readonly host: HostClient) {}

	public async getWorkspaceToken(scope: string): Promise<IWorkspaceToken> {
		return this.host.request('cloudWorkspace.getWorkspaceToken', { scope }) as Promise<IWorkspaceToken>;
	}
}
