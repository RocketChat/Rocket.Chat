import { unescapeHTML } from './unescapeHTML.js';

describe('unescapeHTML', () => {
	it.each([
		['A&&#39;B', "A&'B"],
		['&&amp;', '&&'],
		['&&#x1F600;', '&😀'],
		['&oops &amp;&amp;', '&oops &&'],
		['&unknown; &unterminated', '&unknown; &unterminated'],
		['&#x110000; &amp;lt;', '&#x110000; &lt;'],
	])('decodes references independently in %s', (input, expected) => {
		expect(unescapeHTML(input)).toBe(expected);
	});

	it('works', () => {
		expect(unescapeHTML('&lt;div&gt;Blah &amp; &quot;blah&quot; &amp; &apos;blah&#39;&lt;/div&gt;')).toBe(
			'<div>Blah & "blah" & \'blah\'</div>',
		);
		expect(unescapeHTML('&amp;lt;')).toBe('&lt;');
		expect(unescapeHTML('&apos;')).toBe("'");
		expect(unescapeHTML('&#39;')).toBe("'");
		expect(unescapeHTML('&#0039;')).toBe("'");
		expect(unescapeHTML('&#x4a;')).toBe('J');
		expect(unescapeHTML('&#x04A;')).toBe('J');
		expect(unescapeHTML('&#X4A;')).toBe('&#X4A;');
		expect(unescapeHTML('&_#39;')).toBe('&_#39;');
		expect(unescapeHTML('&#39_;')).toBe('&#39_;');
		expect(unescapeHTML('&amp;#38;')).toBe('&#38;');
		expect(unescapeHTML('&#38;amp;')).toBe('&amp;');
		expect(unescapeHTML('')).toBe('');
		expect(unescapeHTML('&nbsp;')).toBe(' ');
		expect(unescapeHTML('what is the &yen; to &pound; to &euro; conversion process?')).toBe('what is the ¥ to £ to € conversion process?');
		expect(unescapeHTML('&reg; trademark')).toBe('® trademark');
		expect(unescapeHTML('&trade; unregistered trademark')).toBe('™ unregistered trademark');
		expect(unescapeHTML('&copy; 1992. License available for 50 &cent;')).toBe('© 1992. License available for 50 ¢');

		expect(unescapeHTML(null as unknown as string)).toBe('');
		expect(unescapeHTML(undefined as unknown as string)).toBe('');
		expect(unescapeHTML(5 as unknown as string)).toBe('5');
		expect(unescapeHTML(0 as unknown as string)).toBe('0');
		expect(unescapeHTML(false as unknown as string)).toBe('false');
	});

	it('decodes numeric entities beyond the Basic Multilingual Plane', () => {
		expect(unescapeHTML('&#x1F600;')).toBe('😀');
		expect(unescapeHTML('&#128512;')).toBe('😀');
		expect(unescapeHTML('&#x10FFFF;')).toBe('\u{10FFFF}');
	});

	it('leaves out-of-range numeric entities as literal text', () => {
		expect(unescapeHTML('&#x110000;')).toBe('&#x110000;');
		expect(unescapeHTML('&#1114112;')).toBe('&#1114112;');
		expect(unescapeHTML('&#9999999999;')).toBe('&#9999999999;');
	});

	it('leaves inherited object properties as literal text', () => {
		expect(unescapeHTML('&toString;')).toBe('&toString;');
		expect(unescapeHTML('&valueOf;')).toBe('&valueOf;');
		expect(unescapeHTML('&constructor;')).toBe('&constructor;');
		expect(unescapeHTML('&__proto__;')).toBe('&__proto__;');
	});
});
