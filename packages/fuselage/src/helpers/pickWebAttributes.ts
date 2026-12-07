const withheld: ReadonlySet<string> = new Set(['className', 'style', 'children']);

/**
 * Every attribute and handler a consumer passed, to spread on the literal render element of a part that takes the whole
 * attribute set of its element, like a form field: forms and field libraries hand a field more of them than a part
 * could name.
 *
 * One of the `safeCalls` of the `rocket.chat/render-element-spread` lint rule: it never returns a `className` or a
 * `style`, so the rule lets it be spread on a render element.
 */
export const pickWebAttributes = <TProps extends object>(props: TProps): Omit<TProps, 'className' | 'style' | 'children'> => {
	const picked: Record<string, unknown> = {};
	for (const key of Object.keys(props)) {
		if (!withheld.has(key)) {
			picked[key] = (props as Record<string, unknown>)[key];
		}
	}
	return picked as Omit<TProps, 'className' | 'style' | 'children'>;
};
