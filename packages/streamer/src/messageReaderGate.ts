import { Abac } from '@rocket.chat/core-services';
import type { IMessage, ISecurityReaderAccess } from '@rocket.chat/core-typings';
import { isReadableBy } from '@rocket.chat/models';

const READER_TTL = 10_000;
const readers = new Map<string, { access: Promise<ISecurityReaderAccess>; expires: number }>();

const readerAccess = (userId: string): Promise<ISecurityReaderAccess> => {
	const cached = readers.get(userId);
	if (cached && cached.expires > Date.now()) {
		return cached.access;
	}
	const access = Abac.getReaderAccess(userId).then(
		(found) => found ?? [],
		() => [],
	);
	readers.set(userId, { access, expires: Date.now() + READER_TTL });
	return access;
};

/**
 * Forgets the clearances held for a user, or for everyone, so the next labelled message is decided afresh.
 */
export const forgetMessageReaders = (userId?: string): void => {
	if (userId) {
		readers.delete(userId);
		return;
	}
	readers.clear();
};

/**
 * Whether a subscriber may receive a message over the stream: any unlabelled message, and a labelled one only when
 * the subscriber's clearances meet its access requirement. Without an answer about the clearances, nothing labelled.
 */
export const canReceiveMessage = async (
	userId: string | undefined,
	message: Partial<Pick<IMessage, 'securityLabel' | 'securityAccess'>> | undefined,
): Promise<boolean> => {
	if (!message?.securityLabel) {
		return true;
	}
	if (!userId) {
		return false;
	}
	return isReadableBy(message, await readerAccess(userId));
};
