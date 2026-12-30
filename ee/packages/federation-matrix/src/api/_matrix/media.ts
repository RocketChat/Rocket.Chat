import crypto from 'node:crypto';

import type { IUpload } from '@rocket.chat/core-typings';
import { federationSDK } from '@rocket.chat/federation-sdk';
import { Router } from '@rocket.chat/http-router';
import { ajv } from '@rocket.chat/rest-typings';

import { MatrixMediaService } from '../../services/MatrixMediaService';
import { canAccessResourceMiddleware } from '../middlewares/canAccessResource';

const MediaDownloadParamsSchema = {
	type: 'object',
	properties: {
		mediaId: { type: 'string' },
	},
	required: ['mediaId'],
	additionalProperties: false,
};

const ErrorResponseSchema = {
	type: 'object',
	properties: {
		errcode: { type: 'string' },
		error: { type: 'string' },
	},
	required: ['errcode', 'error'],
};

const BufferResponseSchema = {
	type: 'object',
	description: 'Raw file buffer or multipart response',
};

const isMediaDownloadParamsProps = ajv.compile(MediaDownloadParamsSchema);
const isErrorResponseProps = ajv.compile(ErrorResponseSchema);
const isBufferResponseProps = ajv.compile(BufferResponseSchema);

const SECURITY_HEADERS = {
	'X-Content-Type-Options': 'nosniff',
	'X-Frame-Options': 'DENY',
	'Content-Security-Policy': "default-src 'none'; img-src 'self'; media-src 'self'",
	'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
};

function createMultipartResponse(buffer: Buffer, mimeType: string, fileName: string, metadata: Record<string, any> = {}) {
	const boundary = crypto.randomBytes(16).toString('hex');
	const parts: string[] = [];

	parts.push(`--${boundary}`, 'Content-Type: application/json', '', JSON.stringify(metadata));
	parts.push(`--${boundary}`, `Content-Type: ${mimeType}`, `Content-Disposition: attachment; filename="${fileName}"`, '');

	const headerBuffer = Buffer.from(`${parts.join('\r\n')}\r\n`);
	const endBoundary = Buffer.from(`\r\n--${boundary}--\r\n`);

	return {
		// Keep binary payloads out of object traversal during response validation.
		body: new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(headerBuffer);
				controller.enqueue(buffer);
				controller.enqueue(endBoundary);
				controller.close();
			},
		}),
		contentLength: headerBuffer.length + buffer.length + endBoundary.length,
		contentType: `multipart/mixed; boundary=${boundary}`,
	};
}

async function getMediaFile(mediaId: string, serverName: string, origin: string): Promise<{ file: IUpload; buffer: Buffer } | null> {
	const file = await MatrixMediaService.getLocalFileForMatrixNode(mediaId, serverName, origin);
	if (!file) {
		return null;
	}

	const buffer = await MatrixMediaService.getLocalFileBuffer(file);
	return { file, buffer };
}

export const getMatrixMediaRoutes = () => {
	return (
		new Router('/federation')
			// GET /_matrix/federation/v1/media/download/{mediaId}
			// https://spec.matrix.org/v1.19/server-server-api/#get_matrixfederationv1mediadownloadmediaid
			.get(
				'/v1/media/download/:mediaId',
				{
					params: isMediaDownloadParamsProps,
					response: {
						200: isBufferResponseProps,
						401: isErrorResponseProps,
						403: isErrorResponseProps,
						404: isErrorResponseProps,
						429: isErrorResponseProps,
						500: isErrorResponseProps,
					},
					tags: ['Federation', 'Media'],
				},
				canAccessResourceMiddleware('media'),
				async (c) => {
					try {
						const { mediaId } = c.req.param();
						const serverName = federationSDK.getConfig('serverName');

						const result = await getMediaFile(mediaId, serverName, c.get('authenticatedServer'));
						if (!result) {
							return {
								statusCode: 404,
								body: { errcode: 'M_NOT_FOUND', error: 'Media not found' },
							};
						}

						const { file, buffer } = result;

						const mimeType = file.type || 'application/octet-stream';
						const fileName = file.name || mediaId;

						const multipartResponse = createMultipartResponse(buffer, mimeType, fileName);

						return {
							statusCode: 200,
							headers: {
								...SECURITY_HEADERS,
								'content-type': multipartResponse.contentType,
								'content-length': String(multipartResponse.contentLength),
							},
							body: multipartResponse.body,
						};
					} catch (error) {
						return {
							statusCode: 500,
							body: { errcode: 'M_UNKNOWN', error: 'Internal server error' },
						};
					}
				},
			)
			// GET /_matrix/federation/v1/media/thumbnail/{mediaId}
			// https://spec.matrix.org/v1.19/server-server-api/#get_matrixfederationv1mediathumbnailmediaid
			.get(
				'/v1/media/thumbnail/:mediaId',
				{
					params: isMediaDownloadParamsProps,
					response: {
						404: isErrorResponseProps,
					},
					tags: ['Federation', 'Media'],
				},
				canAccessResourceMiddleware('media'),
				async (_c) => ({
					statusCode: 404,
					body: {
						errcode: 'M_UNRECOGNIZED',
						error: 'This endpoint is not implemented on the homeserver side',
					},
				}),
			)
	);
};
