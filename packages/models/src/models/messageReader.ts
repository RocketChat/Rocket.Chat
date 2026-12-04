import type { IMessage, ISecurityReaderAccess, MessageReader } from '@rocket.chat/core-typings';
import type { Filter } from 'mongodb';

/**
 * The messages a reader may read: unlabelled ones, and labelled ones whose access requirement one of the reader's
 * clearances meets. A labelled message without a requirement matches no reader.
 */
export const readableClause = (access: ISecurityReaderAccess): Filter<IMessage> => ({
	$or: [
		{ securityLabel: { $exists: false } },
		...access.map(({ policyId, classifications, keys }) => ({
			'securityAccess.policyId': policyId,
			'securityAccess.classification': { $in: classifications },
			'securityAccess.required': { $not: { $elemMatch: { $nin: keys } } },
			'securityAccess.anyOf': { $not: { $elemMatch: { keys: { $nin: keys } } } },
		})),
	],
});

/**
 * Narrows a message query to what the reader may read, alongside any conditions the query already combines.
 */
export const withReader = <Q extends Filter<IMessage>>(query: Q, reader: MessageReader): Q => {
	if (reader === 'system' || reader === 'unrestricted') {
		return query;
	}
	return { ...query, $and: [...(query.$and ?? []), readableClause(reader)] };
};

/**
 * Whether the reader may read the message, by the same rule as `readableClause`, for messages already loaded.
 */
export const isReadableBy = (message: Partial<Pick<IMessage, 'securityLabel' | 'securityAccess'>>, reader: MessageReader): boolean => {
	if (reader === 'system' || reader === 'unrestricted' || !message.securityLabel) {
		return true;
	}
	const requirement = message.securityAccess;
	if (!requirement) {
		return false;
	}
	return reader.some(
		({ policyId, classifications, keys }) =>
			policyId === requirement.policyId &&
			classifications.includes(requirement.classification) &&
			requirement.required.every((key) => keys.includes(key)) &&
			requirement.anyOf.every((group) => group.keys.some((key) => keys.includes(key))),
	);
};
