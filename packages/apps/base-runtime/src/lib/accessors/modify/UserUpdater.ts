import type { IUserUpdater } from '@rocket.chat/apps-engine/definition/accessors/IUserUpdater';
import type { UserStatusConnection } from '@rocket.chat/apps-engine/definition/users';
import type { IUser } from '@rocket.chat/apps-engine/definition/users/IUser';

import type { HostClient } from '../../host';

export class UserUpdater implements IUserUpdater {
	constructor(private readonly host: HostClient) {}

	public async updateStatusText(user: IUser, statusText: IUser['statusText']) {
		return this.host.request('user.update', { user, updates: { statusText } });
	}

	public async updateStatus(user: IUser, statusText: IUser['statusText'], status: UserStatusConnection) {
		return this.host.request('user.update', { user, updates: { statusText, status } });
	}

	public async updateBio(user: IUser, bio: IUser['bio']) {
		return this.host.request('user.update', { user, updates: { bio } });
	}

	public async updateCustomFields(user: IUser, customFields: IUser['customFields']) {
		return this.host.request('user.update', { user, updates: { customFields } });
	}

	public async deactivate(userId: IUser['id'], confirmRelinquish: boolean) {
		return this.host.request('user.deactivate', { userId, confirmRelinquish });
	}

	public async setActiveState(
		userId: IUser['id'],
		state: Pick<IUser, 'statusDefault' | 'statusSource' | 'statusText' | 'statusExpiresAt' | 'statusId'>,
	): Promise<void> {
		await this.host.request('user.setActiveState', { userId, state });
	}

	public async endActiveState(userId: IUser['id'], statusId?: string): Promise<void> {
		await this.host.request('user.endActiveState', { userId, statusId });
	}
}
