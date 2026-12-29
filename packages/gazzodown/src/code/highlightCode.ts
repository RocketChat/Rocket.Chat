import hljs from 'highlight.js';

export type HighlightedCode = { html: string; className: string };

const MAX_CACHED_BLOCKS = 500;
const MAX_CACHED_CODE_LENGTH = 2000;
const cache = new Map<string, HighlightedCode>();
let cachedLanguageCount = 0;

export const codeBlockClassName = (language: string | undefined): string =>
	!language || language === 'none' ? 'code-colors' : `code-colors language-${language}`;

/** The markup and classes highlight.js gives a code block, reused across calls for short blocks. */
export const highlightCode = (language: string | undefined, code: string): HighlightedCode | undefined => {
	if (typeof document === 'undefined') {
		return undefined;
	}

	// Output depends on which languages are registered, and the app registers more at runtime.
	const languageCount = hljs.listLanguages().length;
	if (languageCount !== cachedLanguageCount) {
		cache.clear();
		cachedLanguageCount = languageCount;
	}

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
			cache.delete(cache.keys().next().value ?? '');
		}
		cache.set(key, highlighted);
	}

	return highlighted;
};
