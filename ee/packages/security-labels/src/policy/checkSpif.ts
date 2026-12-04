import { SpifError } from '../errors';
import type { SpifErrorCode } from '../errors';
import { parseSpif } from './parseSpif';
import type { ParseSpifOptions } from './parseSpif';
import type { Markings, SecurityPolicy, SpifSummary, SpifWarning } from './types';

export type SpifCheckError = { code: SpifErrorCode; message: string; line?: number };

export type SpifCheck =
	| { ok: true; policy: SecurityPolicy; summary: SpifSummary; warnings: SpifWarning[] }
	| { ok: false; error: SpifCheckError };

const phraseCount = (markings: Markings): number => [...markings.values()].reduce((count, { phrases }) => count + phrases.length, 0);

/**
 * The counts an administrator reviews before activating a policy.
 */
export const summarizePolicy = (policy: SecurityPolicy): SpifSummary => {
	const tags = policy.tagSets.flatMap(({ tags }) => tags);
	const categories = tags.flatMap(({ categories }) => categories);
	return {
		id: policy.id,
		name: policy.name,
		version: policy.version,
		schemaVersion: policy.schemaVersion,
		classifications: policy.classifications.length,
		tagSets: policy.tagSets.length,
		categories: categories.length,
		markings: [
			policy.markings,
			...policy.classifications.map(({ markings }) => markings),
			...tags.map(({ markings }) => markings),
			...categories.map(({ markings }) => markings),
		].reduce((count, markings) => count + phraseCount(markings), 0),
	};
};

const numericVersion = (version: string | undefined): number | undefined =>
	version && /^\d+$/.test(version) ? Number(version) : undefined;

/**
 * Why a SPIF may not replace the active one: the same version again, or an older version of the same policy.
 * A different policy is not refused here; replacing one policy with another is the activation flow's decision.
 */
export const replacementRefusal = (candidate: SpifSummary, active: SpifSummary): SpifCheckError | undefined => {
	if (candidate.id !== active.id) {
		return undefined;
	}
	if (candidate.version === active.version) {
		return { code: 'same-as-active', message: `${candidate.name} version ${candidate.version ?? '(none)'} is already active` };
	}
	const [candidateVersion, activeVersion] = [numericVersion(candidate.version), numericVersion(active.version)];
	if (candidateVersion !== undefined && activeVersion !== undefined && candidateVersion < activeVersion) {
		return {
			code: 'older-version',
			message: `${candidate.name} version ${candidateVersion} is older than the active version ${activeVersion}`,
		};
	}
	return undefined;
};

/**
 * Checks an uploaded SPIF without loading it: either the policy with its summary and warnings, or the one error
 * that keeps it from becoming the active policy.
 */
export const checkSpif = (
	xml: string,
	{ active, ...options }: Omit<ParseSpifOptions, 'onWarning'> & { active?: SpifSummary } = {},
): SpifCheck => {
	const warnings: SpifWarning[] = [];
	let policy: SecurityPolicy;
	try {
		policy = parseSpif(xml, { ...options, onWarning: (warning) => warnings.push(warning) });
	} catch (error) {
		if (error instanceof SpifError) {
			return { ok: false, error: { code: error.code, message: error.message, line: error.line } };
		}
		throw error;
	}
	const summary = summarizePolicy(policy);
	const refusal = active && replacementRefusal(summary, active);
	if (refusal) {
		return { ok: false, error: refusal };
	}
	return { ok: true, policy, summary, warnings };
};
