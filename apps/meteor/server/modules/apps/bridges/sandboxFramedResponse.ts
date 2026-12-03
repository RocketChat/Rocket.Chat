// Same flags the UiKit `iframe` block gives app pages, without `allow-same-origin`.
const frameSandboxPolicy = 'sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads';

/**
 * App endpoints share the workspace origin. Loaded in a frame, a page that kept its origin could script the workspace,
 * so it gets an opaque one, however the frame was sandboxed and whichever page navigated it there.
 */
export const sandboxFramedResponse = (
	req: { get(name: string): string | undefined },
	res: { append(name: string, value: string): unknown },
): void => {
	const destination = req.get('sec-fetch-dest');
	if (destination === 'iframe' || destination === 'frame') {
		res.append('Content-Security-Policy', frameSandboxPolicy);
	}
};
