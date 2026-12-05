import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { parseSecurityLabel, securityLabelChild } from './securityLabel';

const p = (xmlString: string): Element => parse(xmlString) as unknown as Element;

const LABEL =
	"<securitylabel xmlns='urn:xmpp:sec-label:0'><displaymarking>SECRET</displaymarking><label><x xmlns='urn:example'/></label></securitylabel>";

describe('parseSecurityLabel', () => {
	it('returns the XEP-0258 label as it arrived (security-labels R2)', () => {
		const parsed = parseSecurityLabel(p(`<message><body>hi</body>${LABEL}</message>`));
		expect(parsed?.label.toString()).toBe(p(LABEL).toString());
		expect(parsed?.all).toHaveLength(1);
	});

	it('returns every label of a stanza that carries more than one, so it can be refused (security-labels R2)', () => {
		expect(parseSecurityLabel(p(`<message><body>hi</body>${LABEL}${LABEL}</message>`))?.all).toHaveLength(2);
	});

	it('ignores a securitylabel in another namespace, and a stanza without one', () => {
		expect(parseSecurityLabel(p("<message><body>hi</body><securitylabel xmlns='urn:example'/></message>"))).toBeUndefined();
		expect(parseSecurityLabel(p('<message><body>hi</body></message>'))).toBeUndefined();
	});
});

describe('securityLabelChild', () => {
	it('gives each stanza its own copy of the label (security-labels R1)', () => {
		const label = p(LABEL);
		const copy = securityLabelChild(label);
		expect(copy).not.toBe(label);
		expect(copy?.toString()).toBe(label.toString());
		expect(securityLabelChild(undefined)).toBeUndefined();
	});
});
