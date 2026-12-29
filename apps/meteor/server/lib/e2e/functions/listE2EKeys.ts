import type { IUserE2EKey } from '@rocket.chat/core-typings';

export const RSA_KEY_TYPE = 'rsa';

export const listE2EKeys = <TKey extends Partial<IUserE2EKey>>(
	rsaKey: TKey,
	keys: (TKey & Pick<IUserE2EKey, 'type'>)[] = [],
): (TKey & Pick<IUserE2EKey, 'type'>)[] => [{ ...rsaKey, type: RSA_KEY_TYPE }, ...keys];
