import type { IRoleRead } from '@rocket.chat/apps-engine/definition/accessors/IRoleRead';
import type { IRole } from '@rocket.chat/apps-engine/definition/roles';

import type { HostClient } from '../../host';

export class RoleRead implements IRoleRead {
	constructor(private readonly host: HostClient) {}

	public getOneByIdOrName(idOrName: string): Promise<IRole | null> {
		return this.host.request('role.getOneByIdOrName', { idOrName });
	}

	public getCustomRoles(): Promise<Array<IRole>> {
		return this.host.request('role.getCustomRoles');
	}
}
