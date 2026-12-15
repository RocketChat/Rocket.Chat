import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { CAPS_NODE, NS_CAPS, capsElement, capsVerification } from './caps';

const query = (body: string): Element =>
	parse(`<query xmlns='http://jabber.org/protocol/disco#info'>${body}</query>`) as unknown as Element;

const FEATURES = `
	<feature var='http://jabber.org/protocol/muc'/>
	<feature var='http://jabber.org/protocol/disco#info'/>
	<feature var='http://jabber.org/protocol/caps'/>
	<feature var='http://jabber.org/protocol/disco#items'/>`;

describe('capsVerification (fmn-spiral-6 info-handlers R6)', () => {
	it('gives the verification string of XEP-0115 section 5.2', () => {
		expect(capsVerification(query(`<identity category='client' type='pc' name='Exodus 0.9.1'/>${FEATURES}`))).toBe(
			'QgayPKawpkPSDYmwT/WM94uAlu0=',
		);
	});

	it('gives the verification string of XEP-0115 section 5.3, extended forms included', () => {
		const complex = query(`
			<identity xml:lang='en' category='client' name='Psi 0.11' type='pc'/>
			<identity xml:lang='el' category='client' name='Ψ 0.11' type='pc'/>
			${FEATURES}
			<x xmlns='jabber:x:data' type='result'>
				<field var='FORM_TYPE' type='hidden'><value>urn:xmpp:dataforms:softwareinfo</value></field>
				<field var='ip_version' type='text-multi'><value>ipv4</value><value>ipv6</value></field>
				<field var='os'><value>Mac</value></field>
				<field var='os_version'><value>10.5.1</value></field>
				<field var='software'><value>Psi</value></field>
				<field var='software_version'><value>0.11</value></field>
			</x>`);
		expect(capsVerification(complex)).toBe('q07IKJEyjvHSyhy//CH0CxmKi8w=');
	});

	it('leaves out a form without a hidden FORM_TYPE (XEP-0115 section 5.4)', () => {
		const plain = `<identity category='client' type='pc' name='Exodus 0.9.1'/>${FEATURES}`;
		const withLooseForm = `${plain}<x xmlns='jabber:x:data' type='result'><field var='os'><value>Mac</value></field></x>`;
		expect(capsVerification(query(withLooseForm))).toBe(capsVerification(query(plain)));
	});

	it('names this software and the SHA-1 hash in the capabilities element', () => {
		expect(capsElement(query(`<identity category='client' type='pc' name='Exodus 0.9.1'/>${FEATURES}`)).attrs).toEqual({
			xmlns: NS_CAPS,
			hash: 'sha-1',
			node: CAPS_NODE,
			ver: 'QgayPKawpkPSDYmwT/WM94uAlu0=',
		});
	});
});
