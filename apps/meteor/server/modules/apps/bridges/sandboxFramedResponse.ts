// Same flags the UiKit `iframe` block gives app pages: no `allow-same-origin`, and popups stay sandboxed.
const frameSandboxPolicy = 'sandbox allow-scripts allow-forms allow-popups allow-downloads';

/**
 * App endpoints share the workspace origin. Loaded in a frame, an `<object>` or an `<embed>`, a page that kept its
 * origin could script the workspace, so it gets an opaque one, however the frame was sandboxed and whichever page
 * navigated it there. Top-level navigations (`document`) and browsers that send no `Sec-Fetch-Dest` are left alone.
 */
export const sandboxFramedResponse = (
	req: { get(name: string): string | undefined },
	res: { append(name: string, value: string): unknown },
): void => {
	// The response depends on the header, so a cache must not serve one destination's response to another.
	res.append('Vary', 'Sec-Fetch-Dest');

	const destination = req.get('sec-fetch-dest');
	if (destination && destination !== 'document') {
		res.append('Content-Security-Policy', frameSandboxPolicy);
	}
};
