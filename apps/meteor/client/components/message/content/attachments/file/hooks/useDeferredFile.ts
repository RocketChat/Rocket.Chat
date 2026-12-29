import { useEffect, useState } from 'react';

import type { DeferredFile, OpenedFile } from '../../../../../../lib/deferredFile';

const BINARY = 'application/octet-stream';

type Request = { file: DeferredFile; retry: boolean };
type Result = { request: Request; opened?: OpenedFile };

// The sender does not say how large the picture is, and the message needs its proportions to draw it.
const measure = async (blob: Blob): Promise<OpenedFile['dimensions']> => {
	const bitmap = await createImageBitmap(blob).catch(() => undefined);
	if (!bitmap) return;
	const { width, height } = bitmap;
	bitmap.close();
	return { width, height };
};

/** Opens the file on request, or right away with `autoOpen`, and holds its content only while the message is shown. */
export const useDeferredFile = (file: DeferredFile, autoOpen: boolean) => {
	const automatic = () => (autoOpen ? { file, retry: false } : undefined);
	const [current, setCurrent] = useState(file.key);
	const [request, setRequest] = useState<Request | undefined>(automatic);
	const [result, setResult] = useState<Result>();

	if (current !== file.key) {
		setCurrent(file.key);
		setRequest(automatic());
		setResult(undefined);
	}

	useEffect(() => {
		if (!request) return;

		let disposed = false;
		let url: string | undefined;

		const open = async () => {
			const { kind, type } = request.file;
			const blob = await request.file.open();
			if (disposed) return;
			// Only a type its sender declared and the engine confirmed may be previewed. Anything else is a plain download.
			const allowed = kind !== 'file' && blob.type === type;
			const dimensions = allowed && kind === 'image' ? await measure(blob) : undefined;
			if (disposed) return;
			const preview = allowed && (kind !== 'image' || !!dimensions);
			url = URL.createObjectURL(preview || blob.type === BINARY ? blob : blob.slice(0, blob.size, BINARY));
			setResult({ request, opened: { url, kind: preview ? kind : 'file', type: preview ? type : BINARY, dimensions } });
		};
		open().catch(() => {
			if (!disposed) setResult({ request });
		});

		return () => {
			disposed = true;
			if (url) URL.revokeObjectURL(url);
		};
	}, [request]);

	const settled = request && result?.request === request ? result : undefined;
	return {
		opened: settled?.opened,
		loading: !!request && !settled,
		failed: !!settled && !settled.opened,
		retried: !!settled?.request.retry,
		open: () => setRequest({ file, retry: !!settled }),
	};
};
