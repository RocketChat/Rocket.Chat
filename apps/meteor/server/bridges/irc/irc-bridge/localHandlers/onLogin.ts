import type Bridge from '..';
import type { ILoginAttempt } from '../../../../lib/auth/ILoginAttempt';
import { registerLocalUser } from '../registerLocalUser';

export default function handleOnLogin(this: Bridge, { user }: ILoginAttempt) {
	return registerLocalUser(this, user, 'handleOnLogin');
}
