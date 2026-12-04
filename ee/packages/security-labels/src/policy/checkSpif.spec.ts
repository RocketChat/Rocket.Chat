import { checkSpif, replacementRefusal } from './checkSpif';
import type { SpifSummary } from './types';
import { exerciseSpif } from '../fixtures/exercisePolicy';
import { NORTH_SHIELD_ID, northShieldSpif } from '../fixtures/northShield';

const spif = (classifications: string, rest = '', root = '') =>
	`<spif:SPIF xmlns:spif="http://www.xmlspif.org/spif"${root}><spif:securityPolicyId name="P" id="2.999.9"/><spif:securityClassifications>${classifications}</spif:securityClassifications>${rest}</spif:SPIF>`;

const one = '<spif:securityClassification name="A" lacv="1" hierarchy="1" color="green"/>';

const errorOf = (xml: string, options?: Parameters<typeof checkSpif>[1]) => {
	const result = checkSpif(xml, options);
	if (result.ok) throw new Error('expected the SPIF to be refused');
	return result.error;
};

const accepted = (xml: string) => {
	const result = checkSpif(xml);
	if (!result.ok) throw new Error(`expected the SPIF to be accepted: ${result.error.message}`);
	return result;
};

const northShieldSummary: SpifSummary = {
	id: NORTH_SHIELD_ID,
	name: 'NORTH SHIELD',
	version: '3',
	schemaVersion: '2.1',
	classifications: 5,
	tagSets: 5,
	categories: 26,
	markings: 67,
};

describe('checkSpif error catalogue', () => {
	it.each([
		['an empty file', '', 'empty'],
		['a file of whitespace', ' \n\t', 'empty'],
		['a file that is not XML', '%PDF-1.7', 'wrong-type'],
		['XML that is not a SPIF', '<html xmlns="http://www.w3.org/1999/xhtml"/>', 'wrong-type'],
		['a SPIF without classifications', spif(''), 'no-classifications'],
		['a SPIF of schema version 3', spif(one, '', ' schemaVersion="3.0"'), 'unsupported-schema-version'],
	])('refuses %s with %s', (_, xml, code) => {
		expect(errorOf(xml).code).toBe(code);
	});

	it('refuses a file over the size limit', () => {
		expect(errorOf(spif(one), { maxBytes: 64 }).code).toBe('oversize');
	});

	it('refuses malformed XML with the line of the unclosed element', () => {
		expect(errorOf(`<spif:SPIF xmlns:spif="http://www.xmlspif.org/spif">\n<spif:securityClassifications>\n</spif:SPIF>`)).toMatchObject({
			code: 'schema',
			line: 2,
		});
	});

	it('refuses a schema violation with the line of the element', () => {
		expect(errorOf(spif(`\n\n<spif:securityClassification name="A" lacv="x" hierarchy="1"/>`))).toMatchObject({ code: 'schema', line: 3 });
	});

	it('refuses a DOCTYPE with its line, before parsing it', () => {
		expect(errorOf(`<?xml version="1.0"?>\n<!DOCTYPE x [<!ENTITY e "boom">]>${spif(one)}`)).toMatchObject({ code: 'schema', line: 2 });
	});

	it('refuses two classifications at the same hierarchy', () => {
		expect(errorOf(spif(`${one}<spif:securityClassification name="B" lacv="2" hierarchy="1"/>`))).toMatchObject({
			code: 'duplicate-hierarchy',
			message: expect.stringContaining('A and B'),
		});
	});

	it('refuses the active version again and an older version of the same policy', () => {
		expect(errorOf(northShieldSpif, { active: northShieldSummary }).code).toBe('same-as-active');
		expect(errorOf(northShieldSpif, { active: { ...northShieldSummary, version: '4' } }).code).toBe('older-version');
	});

	it('accepts a newer version of the active policy, and a different policy', () => {
		expect(checkSpif(northShieldSpif, { active: { ...northShieldSummary, version: '2' } }).ok).toBe(true);
		expect(checkSpif(northShieldSpif, { active: { ...northShieldSummary, id: '2.999.1' } }).ok).toBe(true);
	});

	it('warns when classifications have no colour, and gives them the default palette from green upwards', () => {
		const { policy, warnings } = accepted(northShieldSpif);
		expect(warnings).toContainEqual(expect.objectContaining({ code: 'missing-colour', count: 5 }));
		expect(policy.classifications.map(({ color, colorFromSpif }) => [color, colorFromSpif])).toEqual([
			['#2E7D32', false],
			['#1565C0', false],
			['#6A1B9A', false],
			['#C62828', false],
			['#E65100', false],
		]);
	});
});

describe('checkSpif tolerance', () => {
	it('accepts NORTH SHIELD and summarises it', () => {
		const { summary, warnings } = accepted(northShieldSpif);
		expect(summary).toEqual(northShieldSummary);
		expect(warnings).toContainEqual(expect.objectContaining({ code: 'unknown-extension', count: 1 }));
	});

	it('accepts a SPIF without an XML declaration', () => {
		expect(accepted(northShieldSpif.replace(/^<\?xml[^>]*>\s*/, '')).summary).toEqual(northShieldSummary);
	});

	it('accepts the same category name in two tag sets', () => {
		const tagSet = (id: string) =>
			`<spif:securityCategoryTagSet name="Set ${id}" id="2.999.9.${id}"><spif:securityCategoryTag name="Tag" tagType="permissive"><spif:tagCategory name="SAME" lacv="1"/></spif:securityCategoryTag></spif:securityCategoryTagSet>`;
		expect(
			accepted(spif(one, `<spif:securityCategoryTagSets>${tagSet('1')}${tagSet('2')}</spif:securityCategoryTagSets>`)).summary.categories,
		).toBe(2);
	});

	it('accepts a tag with 93 values', () => {
		const values = Array.from({ length: 93 }, (_, index) => `<spif:tagCategory name="V${index}" lacv="${index + 1}"/>`).join('');
		const tagSets = `<spif:securityCategoryTagSets><spif:securityCategoryTagSet name="Big" id="2.999.9.1"><spif:securityCategoryTag name="Big" tagType="permissive">${values}</spif:securityCategoryTag></spif:securityCategoryTagSet></spif:securityCategoryTagSets>`;
		expect(accepted(spif(one, tagSets)).summary.categories).toBe(93);
	});

	it('counts each top-level extension element once', () => {
		const extensions = '<spif:extensions><x:a xmlns:x="urn:x"><x:b/></x:a><x:c xmlns:x="urn:x"/></spif:extensions>';
		expect(accepted(spif(one, extensions)).warnings).toEqual([expect.objectContaining({ code: 'unknown-extension', count: 2 })]);
	});

	it('gives the same summary whatever the indentation and attribute order', () => {
		const flattened = northShieldSpif.replace(/>\s+</g, '><');
		const reordered = northShieldSpif.replace(/name="NORTH SHIELD" id="([^"]+)"/g, 'id="$1" name="NORTH SHIELD"');
		expect(accepted(flattened).summary).toEqual(northShieldSummary);
		expect(accepted(reordered).summary).toEqual(northShieldSummary);
		expect(accepted(exerciseSpif).summary).toEqual(accepted(exerciseSpif).summary);
	});
});

describe('replacementRefusal', () => {
	it('cannot order versions that are not numbers, so only refuses an identical one', () => {
		const active = { ...northShieldSummary, version: '2026-a' };
		expect(replacementRefusal({ ...northShieldSummary, version: '2025-z' }, active)).toBeUndefined();
		expect(replacementRefusal(active, active)?.code).toBe('same-as-active');
	});
});
