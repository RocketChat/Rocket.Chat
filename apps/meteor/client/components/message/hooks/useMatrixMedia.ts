import { downloadMatrixMedia } from '@rocket.chat/e2ee-matrix/MatrixClient';
import type { MatrixMediaContent } from '@rocket.chat/e2ee-matrix/MatrixMediaContent';
import { parseMatrixMedia } from '@rocket.chat/e2ee-matrix/MatrixMediaContent';
import { useEffect, useMemo, useState } from 'react';

type MediaRequest = { rid: string; media: MatrixMediaContent; retry: boolean };
type MediaResult = {
	request: MediaRequest;
	url?: string;
	preview?: Exclude<MatrixMediaContent['msgtype'], 'm.file'>;
	onPreviewError?: () => void;
};

// A timeline refresh can replace the metadata object without changing the file being verified.
const sameAttachment = (a: MatrixMediaContent, b: MatrixMediaContent) =>
	a === b ||
	(a.msgtype === b.msgtype &&
		a.filename === b.filename &&
		a.info.mimetype === b.info.mimetype &&
		a.info.size === b.info.size &&
		a.file.url === b.file.url &&
		a.file.hashes.sha256 === b.file.hashes.sha256 &&
		a.file.iv === b.file.iv &&
		a.file.key.k === b.file.key.k);

export const useMatrixMedia = (rid: string, raw: unknown) => {
	const media = useMemo(() => {
		try {
			return parseMatrixMedia(raw);
		} catch {
			return undefined;
		}
	}, [raw]);
	const [request, setRequest] = useState<MediaRequest>();
	const [result, setResult] = useState<MediaResult>();
	const active = request?.rid === rid && media && sameAttachment(request.media, media) ? request : undefined;

	if (request && !active) {
		setRequest(undefined);
		setResult(undefined);
	}

	useEffect(() => {
		if (!active) {
			return;
		}

		let disposed = false;
		let url: string | undefined;
		const release = () => {
			if (url) {
				URL.revokeObjectURL(url);
				url = undefined;
			}
		};
		const fail = () => {
			if (!disposed) {
				release();
				setResult({ request: active });
			}
		};
		const download = async () => {
			const { media: attachment } = active;
			const blob = await downloadMatrixMedia(active.rid, attachment);
			if (disposed) {
				return;
			}

			const preview = attachment.msgtype !== 'm.file' && blob.type === attachment.info.mimetype ? attachment.msgtype : undefined;
			const binary = 'application/octet-stream';
			url = URL.createObjectURL(preview || blob.type === binary ? blob : blob.slice(0, blob.size, binary));
			setResult({ request: active, url, preview, onPreviewError: fail });
		};

		void download().catch(fail);

		return () => {
			disposed = true;
			release();
		};
	}, [active]);

	const current = result?.request === active ? result : undefined;
	return {
		media,
		loading: !!active && !current,
		failed: !!current && !current.url,
		url: current?.url,
		preview: current?.preview,
		onPreviewError: current?.onPreviewError,
		retried: current?.request.retry,
		open: () => media && setRequest({ rid, media, retry: !!current }),
	};
};
