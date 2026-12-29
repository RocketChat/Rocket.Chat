import hljs from 'highlight.js';

import { codeBlockClassName, highlightCode } from './highlightCode.js';

const highlightMounted = (className: string, code: string) => {
	const wrapper = document.createElement('pre');
	const element = document.createElement('code');
	element.className = className;
	element.textContent = code;
	wrapper.appendChild(element);
	document.body.appendChild(wrapper);
	hljs.highlightElement(element);
	element.classList.add('hljs');
	wrapper.remove();
	return element;
};

describe('highlightCode', () => {
	it.each([
		['a language', 'js', 'const answer = "<b>" + 42;'],
		['no language', undefined, 'function greet(name) {\n  return "hello " + name;\n}'],
		['the none language', 'none', 'function greet(name) {\n  return "hello " + name;\n}'],
		['an unknown language', 'not-a-language', 'a < b'],
	])('matches highlightElement for a block with %s', (_, language, code) => {
		const expected = highlightMounted(codeBlockClassName(language), code);

		const highlighted = highlightCode(language, code);

		expect(highlighted?.html).toBe(expected.innerHTML);
		expect(highlighted?.className.split(' ').sort()).toEqual([...expected.classList].sort());
	});

	it('does not mix up languages containing a NUL character', () => {
		expect(highlightCode('a', 'b\0c')).not.toBe(highlightCode('a\0b', 'c'));
	});

	it('does not keep long blocks', () => {
		const code = 'let a = 1;\n'.repeat(300);

		expect(highlightCode('js', code)).not.toBe(highlightCode('js', code));
	});

	it('reuses the result for the same block', () => {
		expect(highlightCode('js', 'let a = 1;')).toBe(highlightCode('js', 'let a = 1;'));
	});

	it('drops cached output once a language is registered', () => {
		const code = 'zork until done';
		const before = highlightCode('onec-test', code);

		hljs.registerLanguage('onec-test', () => ({ name: 'onec-test', keywords: { keyword: 'zork until' }, contains: [] }));

		expect(highlightCode('onec-test', code)).not.toEqual(before);
		hljs.unregisterLanguage('onec-test');
	});
});
