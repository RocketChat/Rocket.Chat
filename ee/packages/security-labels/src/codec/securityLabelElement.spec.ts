import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ISecurityLabel } from '@rocket.chat/core-typings';
import type { Element } from '@xmldom/xmldom';

import { STANAG_4774_NAMESPACE, unsignedBinder } from './binder';
import type { LabelBinder } from './binder';
import { decodeBoundSecurityLabel, encodeBoundSecurityLabel } from './boundSecurityLabel';
import { decodeConfidentialityLabel, decodeSecurityLabel, encodeConfidentialityLabel, encodeSecurityLabel } from './securityLabelElement';
import { LabelCodecError } from '../errors';
import { displayMarking } from '../marking/displayMarking';
import { parseSpif } from '../policy/parseSpif';
import { categoryKey } from '../policy/types';
import { NORTH_SHIELD_ID, labelFromJson, northShieldMatrix, northShieldSpif } from '../testing';

const policy = parseSpif(northShieldSpif);
const labelOf = (id: string) => {
	const decision = northShieldMatrix.decisions.find((candidate) => candidate.id === id);
	if (!decision) throw new Error(`No matrix label ${id}`);
	return labelFromJson(policy, decision.label);
};

const categoryKeys = [...policy.categoriesByKey.keys()];
/** Decoding returns categories in SPIF order; the matrix lists them as written */
const inSpifOrder = (label: ISecurityLabel): ISecurityLabel => ({
	...label,
	categories: [...label.categories].sort((a, b) => categoryKeys.indexOf(categoryKey(a)) - categoryKeys.indexOf(categoryKey(b))),
});
const goldenDirectory = join(__dirname, '..', 'fixtures', 'labels');
const golden = (name: string, actual: string): string => {
	const path = join(goldenDirectory, name);
	if (process.env.UPDATE_GOLDEN) {
		writeFileSync(path, `${actual}\n`);
	}
	return readFileSync(path, 'utf8').trimEnd();
};

const NS = 'xmlns:s="urn:nato:stanag:4774:confidentialitymetadatalabel:1:0"';
const wrap = (information: string, rest = '') =>
	`<securitylabel xmlns="urn:xmpp:sec-label:0"><label><s:ConfidentialityLabel ${NS}><s:ConfidentialityInformation>${information}</s:ConfidentialityInformation>${rest}</s:ConfidentialityLabel></label></securitylabel>`;
const POLICY = `<s:PolicyIdentifier URI="urn:oid:${NORTH_SHIELD_ID}">NORTH SHIELD</s:PolicyIdentifier>`;

const codeOf = (run: () => unknown): string | undefined => {
	try {
		run();
	} catch (error) {
		if (error instanceof LabelCodecError) return error.code;
		throw error;
	}
	return undefined;
};

describe('security label codec (provisional until G3)', () => {
	describe('golden files', () => {
		it.each(['L1', 'L9', 'L13'])('writes matrix label %s as its golden XEP-0258 element (R1)', (id) => {
			const xml = encodeSecurityLabel(policy, labelOf(id));
			expect(xml).toBe(golden(`${id}.xml`, xml));
		});

		it('writes the creation and review dates', () => {
			const label = {
				...labelOf('L6'),
				creationDateTime: new Date('2026-12-04T10:00:00.000Z'),
				reviewDateTime: new Date('2027-12-04T10:00:00.000Z'),
			};
			const xml = encodeConfidentialityLabel(policy, label);
			expect(xml).toBe(golden('L6-dated-4774.xml', xml));
		});
	});

	describe('round trip', () => {
		it.each(northShieldMatrix.decisions.map(({ id }) => id))('reads back matrix label %s unchanged (R1, R2)', (id) => {
			const label = labelOf(id);
			const decoded = decodeSecurityLabel(policy, encodeSecurityLabel(policy, label));
			expect(decoded).toEqual(inSpifOrder(label));
		});

		it('keeps the dates of a bare ADatP-4774 label', () => {
			const label = { ...labelOf('L13'), creationDateTime: new Date('2026-12-04T10:00:00.000Z') };
			expect(decodeConfidentialityLabel(policy, encodeConfidentialityLabel(policy, label))).toEqual(inSpifOrder(label));
		});

		it('puts the marking the policy gives in <displaymarking>', () => {
			const { text, fgcolor, bgcolor } = displayMarking(policy, labelOf('L9'), { lang: 'en' });
			expect(encodeSecurityLabel(policy, labelOf('L9'), { lang: 'en' })).toContain(
				`<displaymarking fgcolor="${fgcolor}" bgcolor="${bgcolor}">${text}</displaymarking>`,
			);
		});
	});

	describe('reading what a peer sent', () => {
		it('ignores the display marking and extension elements, and merges repeated categories (R3)', () => {
			const xml = wrap(
				`${POLICY}<s:Classification>SECRET</s:Classification><x:note xmlns:x="urn:example">ignored</x:note>` +
					`<s:Category TagName="Special Category" Type="RESTRICTIVE" URI="urn:oid:2.25.61167118399245373540641464296207614648.4.1"><s:GenericValue>INTEL</s:GenericValue></s:Category>` +
					`<s:Category TagName="Special Category" Type="RESTRICTIVE" URI="urn:oid:2.25.61167118399245373540641464296207614648.4.1"><s:GenericValue>INTEL</s:GenericValue></s:Category>`,
			).replace('<label>', '<displaymarking>TOTALLY UNCLASSIFIED</displaymarking><label>');
			expect(decodeSecurityLabel(policy, xml)).toEqual(
				labelFromJson(policy, { pol: 'NORTH SHIELD', cls: 'SECRET', catl: [{ type: 'R', name: 'Special Category', vals: ['INTEL'] }] }),
			);
		});

		it('accepts a policy named without a URI, and a category given by its lacv', () => {
			const xml = wrap(
				`<s:PolicyIdentifier>NORTH SHIELD</s:PolicyIdentifier><s:Classification>RESTRICTED</s:Classification>` +
					`<s:Category TagName="Operation" Type="PERMISSIVE" URI="urn:oid:2.25.61167118399245373540641464296207614648.4.4"><s:GenericValue>1001</s:GenericValue></s:Category>`,
			);
			expect(decodeSecurityLabel(policy, xml).categories).toEqual(
				labelFromJson(policy, { pol: 'NORTH SHIELD', cls: 'RESTRICTED', catl: [{ type: 'P', name: 'Operation', vals: ['POLAR DAWN'] }] })
					.categories,
			);
		});
	});

	describe('strict parse (R2)', () => {
		it.each([
			['empty', '  '],
			['oversize', wrap(`${POLICY}<s:Classification>${'X'.repeat(70 * 1024)}</s:Classification>`)],
			['malformed', '<securitylabel xmlns="urn:xmpp:sec-label:0"><label>'],
			['malformed', '<!DOCTYPE x [<!ENTITY a "b">]><securitylabel xmlns="urn:xmpp:sec-label:0"/>'],
			['malformed', '<securitylabel xmlns="urn:example"><label/></securitylabel>'],
			['malformed', '<securitylabel xmlns="urn:xmpp:sec-label:0"/>'],
			['malformed', wrap('<s:Classification>SECRET</s:Classification>')],
			['malformed', wrap(POLICY)],
			['malformed', wrap(`${POLICY}${POLICY}<s:Classification>SECRET</s:Classification>`)],
			['malformed', wrap(`${POLICY}<s:Classification>SECRET</s:Classification><s:Unknown/>`)],
			['malformed', wrap(`${POLICY}<s:Classification>SECRET</s:Classification>`, '<s:CreationDateTime>yesterday</s:CreationDateTime>')],
			[
				'malformed',
				wrap(
					`${POLICY}<s:Classification>SECRET</s:Classification><s:Category Type="SOMETIMES" URI="urn:oid:2.25.61167118399245373540641464296207614648.4.1"><s:GenericValue>INTEL</s:GenericValue></s:Category>`,
				),
			],
			[
				'malformed',
				wrap(
					`${POLICY}<s:Classification>SECRET</s:Classification><s:Category Type="RESTRICTIVE" URI="urn:oid:2.25.61167118399245373540641464296207614648.4.1"/>`,
				),
			],
			[
				'unsupported-binding',
				'<securitylabel xmlns="urn:xmpp:sec-label:0"><label><esssecuritylabel xmlns="urn:xmpp:sec-label:ess:0">MQYCAQQGASk=</esssecuritylabel></label></securitylabel>',
			],
			[
				'unknown-policy',
				wrap(`<s:PolicyIdentifier URI="urn:oid:1.3.26.1.3.1">NATO</s:PolicyIdentifier><s:Classification>SECRET</s:Classification>`),
			],
			['unknown-policy', wrap(`<s:PolicyIdentifier>SOUTH SHIELD</s:PolicyIdentifier><s:Classification>SECRET</s:Classification>`)],
			['unknown-classification', wrap(`${POLICY}<s:Classification>COSMIC TOP SECRET</s:Classification>`)],
			['unknown-classification', wrap(`${POLICY}<s:Classification>secret</s:Classification>`)],
			[
				'unknown-category',
				wrap(
					`${POLICY}<s:Classification>SECRET</s:Classification><s:Category Type="RESTRICTIVE" URI="urn:oid:1.2.3"><s:GenericValue>INTEL</s:GenericValue></s:Category>`,
				),
			],
			[
				'unknown-category',
				wrap(
					`${POLICY}<s:Classification>SECRET</s:Classification><s:Category Type="RESTRICTIVE" URI="urn:oid:2.25.61167118399245373540641464296207614648.4.1"><s:GenericValue>GOSSIP</s:GenericValue></s:Category>`,
				),
			],
			[
				'unknown-category',
				wrap(
					`${POLICY}<s:Classification>SECRET</s:Classification><s:Category Type="PERMISSIVE" URI="urn:oid:2.25.61167118399245373540641464296207614648.4.1"><s:GenericValue>INTEL</s:GenericValue></s:Category>`,
				),
			],
		])('refuses with %s', (code, xml) => {
			expect(codeOf(() => decodeSecurityLabel(policy, xml))).toBe(code);
		});

		it('refuses to write a label the policy does not define', () => {
			expect(codeOf(() => encodeSecurityLabel(policy, { ...labelOf('L1'), policyId: '1.2.3' }))).toBe('unknown-policy');
			expect(codeOf(() => encodeSecurityLabel(policy, { ...labelOf('L1'), classification: 99 }))).toBe('unknown-classification');
			expect(
				codeOf(() => encodeSecurityLabel(policy, { ...labelOf('L1'), categories: [{ ...labelOf('L6').categories[0], lacv: '9999' }] })),
			).toBe('unknown-category');
		});
	});

	describe('binder', () => {
		it('lets another binder wrap and unwrap the ADatP-4774 label', () => {
			const WRAP_NS = 'urn:example:binding';
			const wrapping: LabelBinder = {
				bind: (document, confidentialityLabel) => {
					const envelope = document.createElementNS(WRAP_NS, 'binding');
					envelope.appendChild(confidentialityLabel);
					return envelope;
				},
				unbind: (label) => {
					const envelope = Array.from(label.childNodes).find((node) => node.nodeType === node.ELEMENT_NODE) as Element;
					return unsignedBinder.unbind(envelope);
				},
			};
			const xml = encodeBoundSecurityLabel(policy, labelOf('L9'), { binder: wrapping });
			expect(xml).toContain(`<binding xmlns="${WRAP_NS}"><ConfidentialityLabel xmlns="${STANAG_4774_NAMESPACE}">`);
			expect(decodeBoundSecurityLabel(policy, xml, { binder: wrapping })).toEqual(inSpifOrder(labelOf('L9')));
			expect(codeOf(() => decodeSecurityLabel(policy, xml))).toBe('unsupported-binding');
		});
	});
});
