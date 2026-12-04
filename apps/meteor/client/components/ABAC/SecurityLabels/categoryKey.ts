import type { SecurityCategory } from '@rocket.chat/core-typings';

/**
 * Identifies a category value across tag sets.
 */
export const categoryKeyOf = ({ tagSetId, tagType, lacv }: SecurityCategory): string => `${tagSetId}|${tagType}|${lacv}`;
