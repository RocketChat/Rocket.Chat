import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ISecurityClearance, ISecurityLabel, SecurityCategory, SecurityCategoryTagType } from '@rocket.chat/core-typings';

import type { SecurityPolicy } from '../policy/types';

/**
 * The fictional NORTH SHIELD policy and its decision matrix. Labels and clearances in the matrix use the
 * STANAG 4774 JSON form, with names instead of identifiers.
 */
const fixture = (name: string): string => readFileSync(join(__dirname, '..', '..', 'src', 'fixtures', name), 'utf8');

export const northShieldSpif = fixture('north-shield-policy.xml');

export const NORTH_SHIELD_ID = '2.25.61167118399245373540641464296207614648.3.1';

export type JsonCategoryGroup = { type: 'R' | 'P' | 'I'; name: string; vals: string[] };

export type JsonLabel = { pol: string; cls?: string; catl?: JsonCategoryGroup[] };

export type MatrixPerson = { id: string; name: string; clearance: JsonLabel | null };

export type MatrixDecision = {
	id: string;
	tests: string;
	label: JsonLabel;
	marking: string;
	expected: Record<string, { decision: 'permit' | 'deny'; reason?: string }>;
};

export type MatrixInvalidLabel = { id: string; tests: string; label: JsonLabel; error: string };

export type MatrixRoomCase = {
	id: string;
	tests: string;
	label: JsonLabel;
	marking: string;
	expected: 'accept' | 'refuse';
	reason: string;
};

export type NorthShieldMatrix = {
	policy: { name: string; id: string; file: string };
	people: MatrixPerson[];
	decisions: MatrixDecision[];
	invalid_labels: MatrixInvalidLabel[];
	ceiling: { ceiling: JsonLabel; marking: string; cases: MatrixRoomCase[] };
};

export const northShieldMatrix: NorthShieldMatrix = JSON.parse(fixture('north-shield-matrix.json'));

const tagTypesOf: Record<JsonCategoryGroup['type'], SecurityCategoryTagType[]> = {
	R: ['restrictive', 'enumeratedRestrictive'],
	P: ['permissive', 'enumeratedPermissive'],
	I: ['informative'],
};

export class JsonLabelError extends Error {
	constructor(readonly code: string) {
		super(code);
	}
}

const categoriesFromJson = (policy: SecurityPolicy, groups: JsonCategoryGroup[] = []): SecurityCategory[] =>
	groups.flatMap(({ type, name, vals }) => {
		const tags = policy.tagSets.flatMap((tagSet) =>
			tagSet.tags.filter((tag) => tag.name === name && tagTypesOf[type].includes(tag.tagType)),
		);
		if (!tags.length) {
			throw new JsonLabelError('unknown-category-group');
		}
		return vals.map((value) => {
			const category = tags.flatMap((tag) => tag.categories).find((candidate) => candidate.name === value);
			if (!category) {
				throw new JsonLabelError('unknown-category-value');
			}
			return { tagSetId: category.tagSetId, tagType: category.tagType, lacv: category.lacv };
		});
	});

const policyIdFor = (policy: SecurityPolicy, json: JsonLabel): string => {
	if (json.pol !== policy.name) {
		throw new JsonLabelError('policy-mismatch');
	}
	return policy.id;
};

const classificationNamed = (policy: SecurityPolicy, name: string | undefined) => {
	if (!name) {
		throw new JsonLabelError('missing-classification');
	}
	const classification = policy.classifications.find((candidate) => candidate.name === name);
	if (!classification) {
		throw new JsonLabelError('unknown-classification');
	}
	return classification;
};

/**
 * Turns a matrix label into an engine label, failing with the matrix's error code when the label cannot exist
 * under the policy.
 */
export const labelFromJson = (policy: SecurityPolicy, json: JsonLabel): ISecurityLabel => ({
	policyId: policyIdFor(policy, json),
	classification: classificationNamed(policy, json.cls).lacv,
	categories: categoriesFromJson(policy, json.catl),
});

/**
 * Turns a matrix clearance into an engine clearance: the named classification and every one below it in the
 * policy's hierarchy, plus the listed categories.
 */
export const clearanceFromJson = (policy: SecurityPolicy, json: JsonLabel): ISecurityClearance => {
	const highest = classificationNamed(policy, json.cls);
	return {
		policyId: policyIdFor(policy, json),
		classifications: policy.classifications.filter(({ hierarchy }) => hierarchy <= highest.hierarchy).map(({ lacv }) => lacv),
		categories: categoriesFromJson(policy, json.catl),
	};
};
