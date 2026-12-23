export function isMatrixMediaSizeAllowed(size: number, limit: number): boolean {
	return Number.isSafeInteger(size) && size > 0 && Number.isSafeInteger(limit) && (limit === -1 || size <= limit);
}

/** A media origin must match a joined server literally, without URL normalization. */
export function parseMatrixMediaUri(url: unknown): { serverName: string; mediaId: string } | undefined {
	if (typeof url !== 'string' || url.length > 517) return;
	const match = /^mxc:\/\/(([a-zA-Z0-9.-]+)(?::([1-9]\d{0,4}))?)\/([a-zA-Z0-9_-]{1,255})$/.exec(url);
	if (!match) return;
	const [, serverName, host, port, mediaId] = match;
	if (serverName.length > 255 || host.length > 253 || (port && Number(port) > 65535)) return;
	const labels = host.split('.');
	if (labels.some((label) => !/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/.test(label))) return;
	// Exclude noncanonical IPv4 notations that network clients can interpret as a different host.
	if (/^(?:\d+|0x[\da-f]*)$/i.test(labels[labels.length - 1])) {
		if (labels.length !== 4 || labels.some((label) => !/^(?:0|[1-9]\d{0,2})$/.test(label) || Number(label) > 255)) return;
	}
	return { serverName, mediaId };
}
