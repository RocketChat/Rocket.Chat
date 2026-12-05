import type { IAbacAttributeDefinition } from '@rocket.chat/core-typings';

import { canAccess } from './accessControl';
import { attributesFromPolicy, clearanceFromAttributes } from './attributes';
import type { SpifAttribute } from './attributes';
import { parseSpif } from './policy/parseSpif';
import { clearanceFromJson, labelFromJson, northShieldMatrix, northShieldSpif } from './testing/northShield';
import type { JsonLabel } from './testing/northShield';

const policy = parseSpif(northShieldSpif);
const attributes = attributesFromPolicy(policy);

const attributesFromJson = (json: JsonLabel | null): IAbacAttributeDefinition[] => {
	if (!json) return [];
	const named = (name: string): SpifAttribute => {
		const attribute = attributes.find((candidate) => candidate.name === name);
		if (!attribute) throw new Error(`no attribute named ${name}`);
		return attribute;
	};
	return [
		...(json.cls ? [{ key: 'classification', values: [json.cls] }] : []),
		...(json.catl ?? []).map(({ name, vals }) => ({ key: named(name).key, values: vals })),
	];
};

const spif = (tagSets: string, classifications = '<spif:securityClassification name="A" lacv="1" hierarchy="1"/>') =>
	`<spif:SPIF xmlns:spif="http://www.xmlspif.org/spif"><spif:securityPolicyId name="P" id="2.999.9"/><spif:securityClassifications>${classifications}</spif:securityClassifications><spif:securityCategoryTagSets>${tagSets}</spif:securityCategoryTagSets></spif:SPIF>`;

const tagSet = (id: string, name: string, tagType: string, values: string) =>
	`<spif:securityCategoryTagSet name="${name} ${id}" id="2.999.9.${id}"><spif:securityCategoryTag name="${name}" tagType="${tagType}">${values}</spif:securityCategoryTag></spif:securityCategoryTagSet>`;

describe('attributesFromPolicy', () => {
	it('makes NORTH SHIELD an ordered classification attribute and one attribute per tag, each with its rule', () => {
		expect(attributes.map(({ key, rule, values }) => [key, rule, values.length])).toEqual([
			['classification', 'ordered', 5],
			['special-category', 'allOf', 3],
			['releasable-to', 'anyOf', 16],
			['administrative', 'informative', 4],
			['operation', 'anyOf', 2],
			['handling', 'informative', 1],
		]);
		expect(attributes[0].values).toEqual(['UNCLASSIFIED', 'RESTRICTED', 'CONFIDENTIAL', 'SECRET', 'TOP SECRET']);
		expect(attributes[2].source).toEqual({
			policyId: policy.id,
			kind: 'tag',
			tagSetId: '2.25.61167118399245373540641464296207614648.4.2',
			tagType: 'permissive',
			tagName: 'Releasable To',
		});
	});

	it('keeps every key within the ABAC key pattern', () => {
		expect(attributes.every(({ key }) => /^[A-Za-z0-9_-]+$/.test(key))).toBe(true);
	});

	it('lists classifications lowest first whatever their declaration order', () => {
		const reversed = parseSpif(
			spif(
				'',
				'<spif:securityClassification name="HIGH" lacv="9" hierarchy="2"/><spif:securityClassification name="LOW" lacv="1" hierarchy="1"/>',
			),
		);
		expect(attributesFromPolicy(reversed)[0]).toMatchObject({ values: ['LOW', 'HIGH'], lacvs: ['1', '9'] });
	});

	it('gives colliding keys a suffix and names repeated values by their lacv', () => {
		const colliding = parseSpif(
			spif(
				tagSet('1', 'Releasable To', 'permissive', '<spif:tagCategory name="X" lacv="1"/>') +
					tagSet('2', 'Releasable To', 'permissive', '<spif:tagCategory name="X" lacv="1"/>') +
					tagSet('3', 'Classification', 'restrictive', '<spif:tagCategory name="X" lacv="1"/>') +
					tagSet('4', 'Twins', 'restrictive', '<spif:tagCategory name="Y" lacv="1"/><spif:tagCategory name="Y" lacv="2"/>') +
					tagSet('5', '!!!', 'restrictive', '<spif:tagCategory name="Z" lacv="1"/>'),
			),
		);
		const generated = attributesFromPolicy(colliding);
		expect(generated.map(({ key }) => key)).toEqual([
			'classification',
			'releasable-to',
			'releasable-to-2',
			'classification-2',
			'twins',
			'tag-2-999-9-5',
		]);
		expect(generated[4].values).toEqual(['Y (1)', 'Y (2)']);
	});

	it('makes a key from a hostile tag name quickly, without leading or trailing hyphens', () => {
		const name = `${'- '.repeat(20000)}Top Secret${' -'.repeat(20000)}`;
		const started = performance.now();
		const [, generated] = attributesFromPolicy(parseSpif(spif(tagSet('1', name, 'restrictive', '<spif:tagCategory name="X" lacv="1"/>'))));
		expect(generated.key).toBe('top-secret');
		expect(performance.now() - started).toBeLessThan(1000);
	});

	it('keeps all 93 values of a large tag', () => {
		const values = Array.from({ length: 93 }, (_, index) => `<spif:tagCategory name="V${index}" lacv="${index + 1}"/>`).join('');
		const [, big] = attributesFromPolicy(parseSpif(spif(tagSet('1', 'Big', 'permissive', values))));
		expect(big.values).toHaveLength(93);
		expect(big.lacvs[92]).toBe('93');
	});
});

describe('clearanceFromAttributes', () => {
	it.each(northShieldMatrix.people.map((person) => [person.id, person] as const))(
		'reads %s the same as the matrix clearance',
		(_, { clearance }) => {
			expect(clearanceFromAttributes(policy, attributesFromJson(clearance))).toEqual(
				clearance ? clearanceFromJson(policy, clearance) : undefined,
			);
		},
	);

	it('takes the highest classification held', () => {
		expect(clearanceFromAttributes(policy, [{ key: 'classification', values: ['SECRET', 'RESTRICTED'] }])?.classifications).toEqual([
			1, 2, 3, 4,
		]);
	});

	it('gives no clearance without a known classification, and ignores unknown values', () => {
		expect(clearanceFromAttributes(policy, [{ key: 'releasable-to', values: ['NSO'] }])).toBeUndefined();
		expect(clearanceFromAttributes(policy, [{ key: 'classification', values: ['MYSTERY'] }])).toBeUndefined();
		expect(
			clearanceFromAttributes(policy, [
				{ key: 'classification', values: ['RESTRICTED'] },
				{ key: 'releasable-to', values: ['NSO', 'ATLANTIS'] },
				{ key: 'administrative', values: ['STAFF'] },
			])?.categories,
		).toEqual([{ tagSetId: '2.25.61167118399245373540641464296207614648.4.2', tagType: 'permissive', lacv: '1001' }]);
	});
});

describe('NORTH SHIELD decision matrix through attributes', () => {
	const cases = northShieldMatrix.decisions.flatMap((decision) =>
		northShieldMatrix.people.map((person) => [decision.id, person.id, decision, person] as const),
	);

	it.each(cases)('%s for %s', (_, __, decision, person) => {
		const clearance = clearanceFromAttributes(policy, attributesFromJson(person.clearance));
		const permitted = clearance !== undefined && canAccess(policy, labelFromJson(policy, decision.label), clearance);
		expect(permitted ? 'permit' : 'deny').toBe(decision.expected[person.id].decision);
	});

	it.each(northShieldMatrix.ceiling.cases.map((roomCase) => [roomCase.id, roomCase] as const))('room clearance %s', (_, roomCase) => {
		const roomClearance = clearanceFromAttributes(policy, attributesFromJson(northShieldMatrix.ceiling.ceiling));
		const accepted = roomClearance !== undefined && canAccess(policy, labelFromJson(policy, roomCase.label), roomClearance);
		expect(accepted ? 'accept' : 'refuse').toBe(roomCase.expected);
	});
});
