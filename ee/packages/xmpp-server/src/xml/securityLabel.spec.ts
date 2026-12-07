import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { parseSecurityLabel, securityLabelChildren } from './securityLabel';

const p = (xmlString: string): Element => parse(xmlString) as unknown as Element;

const LABEL =
	"<securitylabel xmlns='urn:xmpp:sec-label:0'><displaymarking>SECRET</displaymarking><label><x xmlns='urn:example'/></label></securitylabel>";

const STANAG_4774 = 'urn:nato:stanag:4774:confidentialitymetadatalabel:1:0';
const CONFIDENTIALITY_LABEL = `<ConfidentialityLabel xmlns='${STANAG_4774}' ReviewDateTime='2034-04-18T09:26:56Z'><ConfidentialityInformation><PolicyIdentifier URI='urn:oid:1.2.3'>NORTH SHIELD</PolicyIdentifier><Classification>SECRET</Classification></ConfidentialityInformation></ConfidentialityLabel>`;
const LABEL_4774 = `<securitylabel xmlns='urn:xmpp:sec-label:0'><displaymarking>SECRET</displaymarking><label>${CONFIDENTIALITY_LABEL}</label></securitylabel>`;
const BINDING_DATA = `<BindingData xmlns='urn:nato:stanag:4778:profile:xmpp:1:0'><BindingDataObject><BindingInformation xmlns='urn:nato:stanag:4778:bindinginformation:1:0'><MetadataBindingContainer><MetadataBinding><Metadata><originatorConfidentialityLabel xmlns='${STANAG_4774}' ReviewDateTime='2034-04-18T09:26:56Z'><ConfidentialityInformation><PolicyIdentifier URI='urn:oid:1.2.3'>NORTH SHIELD</PolicyIdentifier><Classification>SECRET</Classification></ConfidentialityInformation></originatorConfidentialityLabel></Metadata><DataReference URI=''/></MetadataBinding></MetadataBindingContainer></BindingInformation></BindingDataObject></BindingData>`;

describe('parseSecurityLabel', () => {
	it('returns the XEP-0258 label as it arrived (security-labels R2)', () => {
		const parsed = parseSecurityLabel(p(`<message><body>hi</body>${LABEL}</message>`));
		expect(parsed?.label.toString()).toBe(p(LABEL).toString());
		expect(parsed?.all).toHaveLength(1);
	});

	it('returns every label of a stanza that carries more than one, so it can be refused (security-labels R2)', () => {
		expect(parseSecurityLabel(p(`<message><body>hi</body>${LABEL}${LABEL}</message>`))?.all).toHaveLength(2);
	});

	it('returns a STANAG 4778 binding as the label when the stanza carries no XEP-0258 one (security-labels R22)', () => {
		const parsed = parseSecurityLabel(p(`<message><body>hi</body>${BINDING_DATA}</message>`));
		expect(parsed?.label.toString()).toBe(p(BINDING_DATA).toString());
		expect(parsed?.all).toHaveLength(1);
	});

	it('returns both forms of a stanza that carries both, the XEP-0258 one first, so the caller can compare them (security-labels R23)', () => {
		const parsed = parseSecurityLabel(p(`<message><body>hi</body>${BINDING_DATA}${LABEL_4774}</message>`));
		expect(parsed?.label.is('securitylabel', 'urn:xmpp:sec-label:0')).toBe(true);
		expect(parsed?.all.map((label) => label.name)).toEqual(['securitylabel', 'BindingData']);
	});

	it('ignores a securitylabel in another namespace, and a stanza without one', () => {
		expect(parseSecurityLabel(p("<message><body>hi</body><securitylabel xmlns='urn:example'/></message>"))).toBeUndefined();
		expect(parseSecurityLabel(p('<message><body>hi</body></message>'))).toBeUndefined();
	});
});

describe('securityLabelChildren', () => {
	it('gives each stanza its own copy of the label (security-labels R1)', () => {
		const label = p(LABEL);
		const [copy, ...rest] = securityLabelChildren(label) ?? [];
		expect(copy).not.toBe(label);
		expect(copy?.toString()).toBe(label.toString());
		expect(rest).toHaveLength(0);
		expect(securityLabelChildren(undefined)).toBeUndefined();
	});

	it('adds the same ADatP-4774 label in a STANAG 4778 binding beside an XEP-0258 label that holds one (security-labels R22)', () => {
		const [copy, binding] = securityLabelChildren(p(LABEL_4774)) ?? [];
		expect(copy?.toString()).toBe(p(LABEL_4774).toString());
		expect(binding?.toString()).toBe(p(BINDING_DATA).toString());
	});

	it('sends a STANAG 4778 binding it was given as it is (security-labels R22)', () => {
		const children = securityLabelChildren(p(BINDING_DATA));
		expect(children?.map((child) => child.toString())).toEqual([p(BINDING_DATA).toString()]);
	});
});
