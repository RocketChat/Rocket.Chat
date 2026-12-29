import type { EncryptedContent } from '@rocket.chat/core-typings';

import * as Xwing from './crypto/xwing';
import { getWrappedKeyId, getWrappingKeyType } from './wrappedRoomKey';

export type E2EEProtection = 'none' | 'standard' | 'post-quantum';

export const getRoomKeyProtection = (roomKey: string | undefined): E2EEProtection =>
	roomKey && getWrappingKeyType(roomKey) === Xwing.KEY_TYPE ? 'post-quantum' : 'standard';

export const getContentProtection = (content: EncryptedContent | undefined, roomKey: string | undefined): E2EEProtection =>
	roomKey && content?.algorithm === 'rc.v2.aes-sha2' && content.kid === getWrappedKeyId(roomKey)
		? getRoomKeyProtection(roomKey)
		: 'standard';
