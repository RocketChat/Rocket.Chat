import type { IRocketChatRecord } from './IRocketChatRecord';
import type { IUser } from './IUser';

/**
 * What an administrator reviews about a security policy (SPIF) before and after activating it.
 */
export type AbacSecurityPolicySummary = {
	id: string;
	name: string;
	version?: string;
	schemaVersion?: string;
	classifications: number;
	tagSets: number;
	categories: number;
	markings: number;
};

/**
 * An uploaded security policy. At most one is active; the others are kept as history.
 */
export interface IAbacSecurityPolicy extends IRocketChatRecord {
	policyId: string;
	name: string;
	version?: string;
	summary: AbacSecurityPolicySummary;
	xml: string;
	active: boolean;
	uploadedAt: Date;
	uploadedBy: Pick<IUser, '_id' | 'username'>;
	activatedAt?: Date;
	deactivatedAt?: Date;
}

/**
 * Something in an uploaded SPIF that was tolerated, such as a marking without a colour.
 */
export type AbacSecurityPolicyWarning = { code: string; count: number; message: string };

/**
 * The reason an uploaded SPIF cannot become the active policy, with the line it was found on when known.
 */
export type AbacSecurityPolicyProblem = { code: string; message: string; line?: number };

/**
 * The result of checking an uploaded SPIF before it is activated.
 */
export type AbacSecurityPolicyCheck =
	| { ok: true; summary: AbacSecurityPolicySummary; warnings: AbacSecurityPolicyWarning[] }
	| { ok: false; error: AbacSecurityPolicyProblem };
