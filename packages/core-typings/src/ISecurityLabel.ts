import * as z from 'zod';

import { TimestampSchema } from './utils';

/**
 * The kind of a SPIF `securityCategoryTag`: enumerated tags keep their `enumType`, and `tagType7` tags are informative.
 * STANAG 4774 collapses these to its `Category@Type` values PERMISSIVE, RESTRICTIVE and INFORMATIVE.
 */
export const SecurityCategoryTagTypeSchema = z.enum([
	'restrictive',
	'permissive',
	'enumeratedRestrictive',
	'enumeratedPermissive',
	'informative',
]);

export type SecurityCategoryTagType = z.infer<typeof SecurityCategoryTagTypeSchema>;

/**
 * One category value, identified the way an ESS security label identifies it.
 */
export const SecurityCategorySchema = z.object({
	/** OID of the SPIF `securityCategoryTagSet` */
	tagSetId: z.string().describe('OID of the SPIF `securityCategoryTagSet`'),
	tagType: SecurityCategoryTagTypeSchema,
	/** The `lacv` of the SPIF `tagCategory`, as written in the SPIF */
	lacv: z.string().describe('The `lacv` of the SPIF `tagCategory`, as written in the SPIF'),
});

export type SecurityCategory = z.infer<typeof SecurityCategorySchema>;

/**
 * A confidentiality label bound to a piece of data (STANAG 4774 `ConfidentialityInformation`).
 * Names and markings are not stored: they are derived from the policy, so a SPIF update re-renders every label.
 */
export const ISecurityLabelSchema = z.object({
	/** OID of the SPIF `securityPolicyId` */
	policyId: z.string().describe('OID of the SPIF `securityPolicyId`'),
	/** The `lacv` of the SPIF `securityClassification` */
	classification: z.number().describe('The `lacv` of the SPIF `securityClassification`'),
	categories: z.array(SecurityCategorySchema),
	creationDateTime: TimestampSchema.optional(),
	reviewDateTime: TimestampSchema.optional(),
});

export type ISecurityLabel = z.infer<typeof ISecurityLabelSchema>;

/**
 * What a user may read, or what a room may carry, under one policy.
 */
export const ISecurityClearanceSchema = z.object({
	policyId: z.string(),
	/** `lacv`s of the classifications covered */
	classifications: z.array(z.number()).describe('`lacv`s of the classifications covered'),
	categories: z.array(SecurityCategorySchema),
});

export type ISecurityClearance = z.infer<typeof ISecurityClearanceSchema>;

/**
 * The user-facing rendition of a label (XEP-0258 `displaymarking`).
 */
export const SecurityLabelDisplayMarkingSchema = z.object({
	text: z.string(),
	fgcolor: z.string(),
	bgcolor: z.string(),
});

export type SecurityLabelDisplayMarking = z.infer<typeof SecurityLabelDisplayMarkingSchema>;

/**
 * One label a sender may pick (XEP-0258 catalog `item`).
 */
export const SecurityLabelCatalogItemSchema = z.object({
	/** Human-readable path that identifies the item in the catalog */
	selector: z.string().describe('Human-readable path that identifies the item in the catalog'),
	default: z.boolean(),
	label: ISecurityLabelSchema,
	marking: SecurityLabelDisplayMarkingSchema,
});

export type SecurityLabelCatalogItem = z.infer<typeof SecurityLabelCatalogItemSchema>;

/**
 * What a reader must hold to read a labeled message, flattened so a database query can check it: the classification,
 * every key in `required`, and at least one key of each `anyOf` group. Keys identify categories as
 * `tagSetId|tagType|lacv`.
 */
export const ISecurityAccessRequirementSchema = z.object({
	policyId: z.string(),
	classification: z.number(),
	required: z.array(z.string()),
	anyOf: z.array(z.object({ keys: z.array(z.string()) })),
});

export type ISecurityAccessRequirement = z.infer<typeof ISecurityAccessRequirementSchema>;

/**
 * A reader's clearances flattened the same way, one entry per policy.
 */
export type ISecurityReaderAccess = {
	policyId: string;
	classifications: number[];
	keys: string[];
}[];
