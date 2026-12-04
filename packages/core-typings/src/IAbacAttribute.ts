import type { IRocketChatRecord } from './IRocketChatRecord';

export interface IAbacAttributeDefinition {
	/**
	 * Validation expectation (NOT enforced here, must be enforced by caller):
	 *   /^[A-Za-z0-9_-]+$/
	 */
	key: string;

	/**
	 * List of string values for this attribute key.
	 */
	values: string[];
}

/**
 * How a room's values for an attribute are met by a person's: `allOf` needs every value, `anyOf` at least one,
 * `ordered` the value or any later one in the definition's order, and `informative` is never evaluated.
 */
export type AbacAttributeRule = 'allOf' | 'anyOf' | 'ordered' | 'informative';

/**
 * An attribute someone may assign to a room, with the rule its values are met by when it has one.
 */
export type IAbacAssignableAttribute = IAbacAttributeDefinition & { rule?: AbacAttributeRule };

export interface IAbacAttribute extends IRocketChatRecord, IAbacAttributeDefinition {
	/** Absent on attributes defined by hand, which are evaluated as `allOf` */
	rule?: AbacAttributeRule;
	/** Set on attributes generated from a security policy (SPIF) */
	source?: { kind: 'spif'; policyId: string; tagSetId?: string; tagType?: string };
}
