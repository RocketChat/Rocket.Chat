import type { IUser } from '@rocket.chat/core-typings';

import type Bridge from '..';
import { registerLocalUser } from '../registerLocalUser';

export default function handleOnCreateUser(this: Bridge, user: Pick<IUser, '_id' | 'username'>) {
	return registerLocalUser(this, user, 'handleOnCreateUser');
}
