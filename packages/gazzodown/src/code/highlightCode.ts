import hljs from 'highlight.js';

export type HighlightedCode = { html: string; className: string };

const MAX_CACHED_BLOCKS = 500;
const MAX_CACHED_CODE_LENGTH = 2000;
const cache = new Map<string, HighlightedCode>();

export const codeBlockClassName = (language: string | undefined): string =>
	!language || language === 'none' ? 'code-colors' : `code-colors language-${language}`;

/** The markup and classes highlight.js gives a code block, reused across calls for short blocks. */
export const highlightCode = (language: string | undefined, code: string): HighlightedCode => {
	const key = JSON.stringify([language, code]);
	const cached = cache.get(key);
	if (cached) {
		return cached;
	}

	const element = document.createElement('code');
	element.className = codeBlockClassName(language);
	element.textContent = code;
	hljs.highlightElement(element);
	element.classList.add('hljs');

	const highlighted = { html: element.innerHTML, className: element.className };

	if (code.length <= MAX_CACHED_CODE_LENGTH) {
		if (cache.size >= MAX_CACHED_BLOCKS) {
			cache.clear();
		}
		cache.set(key, highlighted);
	}

	return highlighted;
};
