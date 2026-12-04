import type { ISecurityLabel, SecurityCategory, SecurityCategoryTagType, SecurityLabelOptions } from '@rocket.chat/core-typings';

import { AbacContractError, AbacErrorCode } from './errors';

/**
 * The label a workspace gives a message whose room has no default: none, or the lowest or highest classification the
 * sender may use there.
 */
export type WorkspaceDefaultLabel = 'none' | 'lowest' | 'highest';

export const isWorkspaceDefaultLabel = (value: unknown): value is WorkspaceDefaultLabel =>
	value === 'none' || value === 'lowest' || value === 'highest';

const tagTypes = new Set<SecurityCategoryTagType>([
	'restrictive',
	'permissive',
	'enumeratedRestrictive',
	'enumeratedPermissive',
	'informative',
]);

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const toCategory = (value: unknown): SecurityCategory | undefined => {
	if (!isRecord(value)) {
		return undefined;
	}
	const { tagSetId, tagType, lacv } = value;
	if (typeof tagSetId !== 'string' || typeof lacv !== 'string' || !tagTypes.has(tagType as SecurityCategoryTagType)) {
		return undefined;
	}
	return { tagSetId, tagType: tagType as SecurityCategoryTagType, lacv };
};

/**
 * Reads the label a client sent with a message, keeping only the fields a sender chooses: dates are set by the server.
 * Anything that is not a label is refused rather than ignored.
 */
export const readSentLabel = (value: unknown): ISecurityLabel | undefined => {
	if (value === undefined || value === null) {
		return undefined;
	}
	const invalid = new AbacContractError(AbacErrorCode.SecurityLabelInvalid);
	if (!isRecord(value)) {
		throw invalid;
	}
	const { policyId, classification, categories = [] } = value;
	if (typeof policyId !== 'string' || !Number.isInteger(classification) || !Array.isArray(categories)) {
		throw invalid;
	}
	const read = categories.map(toCategory);
	if (read.some((category) => !category)) {
		throw invalid;
	}
	return { policyId, classification: classification as number, categories: read as SecurityCategory[] };
};

/**
 * The workspace default for a sender: the lowest or highest classification they may use in the room, with no category.
 */
export const workspaceDefaultLabel = (options: SecurityLabelOptions, mode: WorkspaceDefaultLabel): ISecurityLabel | undefined => {
	const { classifications } = options;
	if (mode === 'none' || !classifications.length) {
		return undefined;
	}
	const picked = mode === 'lowest' ? classifications[0] : classifications[classifications.length - 1];
	return { policyId: options.policyId, classification: picked.lacv, categories: [] };
};
