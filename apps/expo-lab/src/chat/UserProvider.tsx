import type { IUser } from '@rocket.chat/core-typings';
import { UserContext } from '@rocket.chat/ui-contexts';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';

import type { ChatSDK } from './sdk';

type Props = {
	sdk: ChatSDK;
	userId: string;
	logout: () => Promise<void>;
	children: ReactNode;
};

export function UserProvider({ sdk, userId, logout, children }: Props) {
	const [user, setUser] = useState<IUser | null>(null);

	useEffect(() => {
		let live = true;
		void sdk.rest
			.get('/v1/me')
			.then((me) => live && setUser(me as unknown as IUser))
			.catch(() => undefined);
		return () => {
			live = false;
		};
	}, [sdk]);

	const onLogout = useCallback(
		(fn: () => void) => sdk.account.onLogout(fn),
		[sdk],
	);

	// ponytail: query* stubs — need mongodb Filter types, unused by expo-lab screens
	const stub = useCallback(() => [() => () => undefined, () => undefined] as const, []);
	const stubList = useCallback(() => [() => () => undefined, () => []] as const, []);

	const value = useMemo(
		() => ({
			userId,
			user,
			queryPreference: stub as any,
			querySubscription: stub as any,
			queryRoom: stub as any,
			querySubscriptions: stubList as any,
			logout,
			onLogout,
		}),
		[userId, user, stub, stubList, logout, onLogout],
	);

	return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
}
