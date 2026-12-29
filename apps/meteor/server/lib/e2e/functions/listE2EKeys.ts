import type { IUserE2EKey } from '@rocket.chat/core-typings';

export const RSA_KEY_TYPE = 'rsa';

const TYPED_ROOM_KEY = /\.([a-z]+)\.[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+$/;

export const getRoomKeyType = (roomKey: string): string => TYPED_ROOM_KEY.exec(roomKey)?.[1] ?? RSA_KEY_TYPE;

export const listE2EKeys = <TKey extends Partial<IUserE2EKey>>(
	rsaKey: TKey,
	keys: (TKey & Pick<IUserE2EKey, 'type'>)[] = [],
): (TKey & Pick<IUserE2EKey, 'type'>)[] => [{ ...rsaKey, type: RSA_KEY_TYPE }, ...keys];
