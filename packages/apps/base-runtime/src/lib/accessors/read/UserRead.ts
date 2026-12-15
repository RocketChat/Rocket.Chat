import type { IUserRead } from '@rocket.chat/apps-engine/definition/accessors';
import type { IUser } from '@rocket.chat/apps-engine/definition/users';

import type { HostClient } from '../../host';

export class UserRead implements IUserRead {
	constructor(private readonly host: HostClient) {}

	public getById(id: string): Promise<IUser> {
		return this.host.request('user.getById', { id });
	}

	public getByUsername(username: string): Promise<IUser> {
		return this.host.request('user.getByUsername', { username });
	}

	public getBySipExtension(extension: string): Promise<IUser | undefined> {
		if (!extension) {
			return Promise.resolve(undefined);
		}

		return this.host.request('user.getBySipExtension', { extension });
	}

	// The parameter is kept for the `IUserRead` interface: the host answers with the user of the calling app.
	public getAppUser(_appId?: string): Promise<IUser | undefined> {
		return this.host.request('user.getAppUser', {});
	}

	public getUserUnreadMessageCount(uid: string): Promise<number> {
		return this.host.request('user.getUserUnreadMessageCount', { uid });
	}

	public getUserRoomIds(userId: string): Promise<string[]> {
		return this.host.request('user.getUserRoomIds', { userId });
	}
}
