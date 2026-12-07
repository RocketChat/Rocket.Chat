import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import { expect } from 'chai';

import { buildOutlookAddInScript } from './outlookAddInScript';

/** The add-in library as the pane gets it, run against a stand-in for the page's `window`. */
const loadLibrary = () => {
	const source = readFileSync(path.resolve(__dirname, '../../private/outlook-addin/taskpane.js'), 'utf8');
	const window: Record<string, any> = {};

	new Function('window', buildOutlookAddInScript(source, {}))(window);

	return window.RocketChatAddIn;
};

describe('RocketChatAddIn.toHtml', () => {
	const { toHtml } = loadLibrary();

	// A template may link anywhere — the default goes through go.rocket.chat — so no one link is special.
	it('should make every link clickable', () => {
		expect(toHtml('Web: https://a.example/x\nApp: http://b.example/y')).to.equal(
			'Web: <a href="https://a.example/x">https://a.example/x</a><br>App: <a href="http://b.example/y">http://b.example/y</a>',
		);
	});

	it('should keep the query of a link whole, escaped for the attribute', () => {
		expect(toHtml('https://go.example/c?host=h&path=c%2F1')).to.equal(
			'<a href="https://go.example/c?host=h&amp;path=c%2F1">https://go.example/c?host=h&amp;path=c%2F1</a>',
		);
	});

	it('should leave the punctuation that ends a sentence out of the link', () => {
		expect(toHtml('Join at https://a.example/x.')).to.equal('Join at <a href="https://a.example/x">https://a.example/x</a>.');
	});

	// The template is an admin's text; none of it may become markup.
	it('should escape everything else', () => {
		expect(toHtml('<b>PIN</b> & "more"')).to.equal('&lt;b&gt;PIN&lt;/b&gt; &amp; &quot;more&quot;');
	});
});
