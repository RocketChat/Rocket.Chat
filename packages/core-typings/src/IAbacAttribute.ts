import * as z from 'zod';

import { IRocketChatRecordSchema } from './IRocketChatRecord.js';

export const IAbacAttributeDefinitionSchema = z.object({
	/**
	 * Validation expectation (NOT enforced here, must be enforced by caller):
	 *   /^[A-Za-z0-9_-]+$/
	 */
	key: z.string().describe('Validation expectation (NOT enforced here, must be enforced by caller):\n  /^[A-Za-z0-9_-]+$/'),

	/**
	 * List of string values for this attribute key.
	 */
	values: z.array(z.string()).describe('List of string values for this attribute key.'),
});

export type IAbacAttributeDefinition = z.infer<typeof IAbacAttributeDefinitionSchema>;

export const IAbacAttributeSchema = IRocketChatRecordSchema.extend(IAbacAttributeDefinitionSchema.shape);

export type IAbacAttribute = z.infer<typeof IAbacAttributeSchema>;
