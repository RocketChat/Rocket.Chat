import mermaid from '@mermaid-js/mermaid-base';

export type MermaidTheme = 'default' | 'dark';

export type MermaidImage = { src: string; width: number; height: number };

const MAX_CACHED_DIAGRAMS = 100;
const cache = new Map<string, MermaidImage>();

const registered = mermaid.registerPlugins([
	{ id: 'flowchart', loader: () => import('@mermaid-js/diagram-flowchart') },
	{ id: 'sequence', loader: () => import('@mermaid-js/diagram-sequence') },
	{ id: 'state', loader: () => import('@mermaid-js/diagram-state') },
	{ id: 'class', loader: () => import('@mermaid-js/diagram-class') },
	{ id: 'er', loader: () => import('@mermaid-js/diagram-er') },
	{ id: 'gantt', loader: () => import('@mermaid-js/diagram-gantt') },
]);

const cacheKey = (code: string, theme: MermaidTheme) => `${theme}\n${code}`;

export const getCachedMermaid = (code: string, theme: MermaidTheme): MermaidImage | undefined => cache.get(cacheKey(code, theme));

/**
 * Draws a diagram as an image source. Show it only through an `<img>`: there the browser runs no script and loads
 * no external resource from it, while the same SVG inline would let the author of a message do both.
 */
export const renderMermaid = async (code: string, theme: MermaidTheme): Promise<MermaidImage> => {
	await registered;

	// ponytail: draws on the main thread; move to a Web Worker with a timeout before this is on by default
	const { svg, width, height } = await mermaid.render('mermaid', code, {
		config: { theme, securityLevel: 'strict', maxTextSize: 10_000 },
	});

	const image = { src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, width, height };

	if (cache.size >= MAX_CACHED_DIAGRAMS) {
		cache.delete(cache.keys().next().value ?? '');
	}
	cache.set(cacheKey(code, theme), image);

	return image;
};
