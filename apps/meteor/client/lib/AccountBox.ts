import type { UserStatus } from '@rocket.chat/core-typings';
import type { Keys as IconName } from '@rocket.chat/icons';
import type { TranslationKey, LocationPathname } from '@rocket.chat/ui-contexts';

import { rejectWithErrorBody } from './rejectWithErrorBody';
import { sdk } from './SDKClient';

export type AccountBoxItem = {
	name: TranslationKey;
	icon: IconName;
	href: LocationPathname;
	sideNav?: string;
	condition: () => boolean;
};

class AccountBoxBase {
	public setStatus(status: UserStatus, statusText?: string): any {
		return sdk.rest.post('/v1/users.setStatus', { status, message: statusText }).catch(rejectWithErrorBody);
	}
}

export const AccountBox = new AccountBoxBase();
