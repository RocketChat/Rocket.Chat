import { ajv, ajvQuery } from '@rocket.chat/rest-typings';

import { isMatrixMediaSizeAllowed } from '../../../lib/matrixMedia';

export type MatrixMediaScope = { rid: string; deviceId: string };
export type MatrixMediaDownload = MatrixMediaScope & { url: string; size: number };

const scope = {
	rid: { type: 'string', minLength: 1, description: 'The Rocket.Chat room ID for the encrypted file.' },
	deviceId: { type: 'string', pattern: '^RC[0-9a-f]{32}$', description: 'The Matrix device ID of the requesting Rocket.Chat client.' },
};

export const isMatrixMediaScope = ajvQuery.compile<MatrixMediaScope>({
	type: 'object',
	properties: scope,
	required: ['rid', 'deviceId'],
	additionalProperties: false,
});

export const isMatrixMediaDownload = ajv.compile<MatrixMediaDownload>({
	type: 'object',
	properties: {
		...scope,
		url: { type: 'string', maxLength: 517 },
		size: { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER },
	},
	required: ['rid', 'deviceId', 'url', 'size'],
	additionalProperties: false,
});

/** Bound actual bytes even when a proxy omits the content length. */
export async function readMatrixMedia(request: Request, limit: number): Promise<Buffer | undefined> {
	const { headers, body } = request;
	if (!body || headers.get('content-type') !== 'application/octet-stream' || headers.has('content-encoding')) return;
	const length = headers.get('content-length');
	const declared = length === null ? undefined : Number(length);
	if (declared !== undefined && !isMatrixMediaSizeAllowed(declared, limit)) return;

	const reader = body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	try {
		for (;;) {
			const { value, done } = await reader.read();
			if (done) break;
			size += value.byteLength;
			if (!isMatrixMediaSizeAllowed(size, declared ?? limit)) {
				await reader.cancel();
				return;
			}
			chunks.push(value);
		}
	} finally {
		reader.releaseLock();
	}
	if (!size || (declared !== undefined && size !== declared)) return;
	return Buffer.concat(chunks, size);
}

export function binaryMatrixMedia(buffer: Buffer) {
	return {
		statusCode: 200 as const,
		headers: {
			'Content-Type': 'application/octet-stream',
			'Content-Length': String(buffer.length),
			'Cache-Control': 'no-store, no-transform',
			'X-Content-Type-Options': 'nosniff',
		},
		body: new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(buffer);
				controller.close();
			},
		}),
	};
}
