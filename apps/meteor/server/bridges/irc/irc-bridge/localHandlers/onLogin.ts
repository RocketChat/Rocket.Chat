import type { ILoginAttempt } from '@rocket.chat/accounts';

import type Bridge from '..';
import { registerLocalUser } from '../registerLocalUser';

export default function handleOnLogin(this: Bridge, { user }: ILoginAttempt) {
	return registerLocalUser(this, user, 'handleOnLogin');
}
