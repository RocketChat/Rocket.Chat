import { isE2EEUpload } from '@rocket.chat/core-typings';
import { Uploads } from '@rocket.chat/models';
import { ajv } from '@rocket.chat/rest-typings';

import { callRestEndpoint, type McpResponseBudget } from './dispatch';
import { toFileToolContent, type ToolContent } from './fileContent';
import type { McpAuth } from './server';
import { getMimeType } from '../../../../lib/mimeTypes';
import { canAccessRoomIdAsync } from '../../../../server/lib/authorization/canAccessRoom';
import { FileUpload } from '../../../../server/lib/media/file-upload';
import { settings } from '../../../../server/settings/cached';

export type McpToolResult = { content: ToolContent[]; isError: boolean };

export type McpToolContext = { auth: McpAuth; clientIp?: string; responseBudget?: McpResponseBudget };

/** A tool the MCP server runs itself, for work no single REST endpoint does over JSON. */
export type McpLocalTool = {
	name: string;
	description: string;
	inputSchema: Record<string, unknown>;
	call: (args: Record<string, unknown>, context: McpToolContext) => Promise<McpToolResult>;
};

const MEBIBYTE = 1024 * 1024;
// Why each file tool has a size limit of its own: ../../../../../docs/features/mcp-server.md#files
const SEND_FILE_MAX_SIZE_MIB = 10;
const READ_FILE_MAX_SIZE_MIB = 3;

const failure = (errorType: string, error: string): McpToolResult => ({
	content: [{ type: 'text', text: JSON.stringify({ success: false, errorType, error }) }],
	isError: true,
});

const fromRestResult = ({ ok, body }: { ok: boolean; body: unknown }): McpToolResult => ({
	content: [{ type: 'text', text: JSON.stringify(body) }],
	isError: !ok,
});

const isPaddedBase64 = (value: string): boolean => value.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(value);

type SendFileArgs = {
	rid: string;
	fileName: string;
	content: string;
	encoding?: 'base64' | 'utf8';
	mimeType?: string;
	msg?: string;
	description?: string;
	tmid?: string;
};

const sendFileSchema = {
	type: 'object',
	properties: {
		rid: { type: 'string', minLength: 1, description: 'The ID of the room to send the file to.' },
		fileName: {
			type: 'string',
			minLength: 1,
			maxLength: 255,
			description: 'The name of the file, including its extension. A path is reduced to its last segment.',
		},
		content: {
			type: 'string',
			minLength: 1,
			description: 'The file content, encoded as `encoding` says. Base64 is the standard alphabet, padded, with no line breaks.',
		},
		encoding: {
			type: 'string',
			enum: ['base64', 'utf8'],
			description: 'How `content` is encoded: `base64` (the default) for any file, `utf8` to send a text file as plain text.',
		},
		mimeType: {
			type: 'string',
			maxLength: 255,
			description: 'The media type of the file, as in `text/markdown`. When omitted, it is inferred from the extension of `fileName`.',
		},
		msg: { type: 'string', description: 'The text of the message the file is posted with.' },
		description: { type: 'string', description: 'A description of the file.' },
		tmid: { type: 'string', minLength: 1, description: 'The ID of the thread to post the file in.' },
	},
	required: ['rid', 'fileName', 'content'],
	additionalProperties: false,
};

const validateSendFileArgs = ajv.compile<SendFileArgs>(sendFileSchema);

const sendFile: McpLocalTool = {
	name: 'send_file',
	description: `Upload a file to a room and post it as a message, in a thread when \`tmid\` is given. The file can have up to ${SEND_FILE_MAX_SIZE_MIB} MiB, or up to the workspace maximum file size when that is lower, and its media type must be one the workspace accepts.`,
	inputSchema: sendFileSchema,
	async call(args, { auth, clientIp, responseBudget }) {
		if (!validateSendFileArgs(args)) {
			return failure('error-invalid-params', ajv.errorsText(validateSendFileArgs.errors));
		}

		const { rid, fileName, content, encoding = 'base64', mimeType, msg, description, tmid } = args;

		if (Buffer.byteLength(content, encoding) > SEND_FILE_MAX_SIZE_MIB * MEBIBYTE) {
			return failure('error-file-too-large', `The file is too large. send_file accepts files of up to ${SEND_FILE_MAX_SIZE_MIB} MiB.`);
		}

		if (encoding === 'base64' && !isPaddedBase64(content)) {
			return failure('error-invalid-params', '`content` is not valid base64. To send a text file as plain text, set `encoding` to `utf8`.');
		}

		const name = fileName.split(/[\\/]/).pop();
		if (!name || name === '.' || name === '..') {
			return failure('error-invalid-params', '`fileName` does not name a file.');
		}

		const form = new FormData();
		form.append(
			'file',
			new Blob([Buffer.from(content, encoding)], { type: mimeType ?? getMimeType('application/octet-stream', name) }),
			name,
		);

		const upload = await callRestEndpoint(
			{ method: 'POST', path: `/api/v1/rooms.media/${encodeURIComponent(rid)}`, body: form },
			auth,
			clientIp,
			responseBudget,
		);
		const fileId = (upload.body as { file?: { _id?: unknown } } | undefined)?.file?._id;
		if (!upload.ok || typeof fileId !== 'string') {
			return fromRestResult(upload);
		}

		return fromRestResult(
			await callRestEndpoint(
				{
					method: 'POST',
					path: `/api/v1/rooms.mediaConfirm/${encodeURIComponent(rid)}/${encodeURIComponent(fileId)}`,
					body: { ...(msg !== undefined && { msg }), ...(description !== undefined && { description }), ...(tmid && { tmid }) },
				},
				auth,
				clientIp,
				responseBudget,
			),
		);
	},
};

const readFileSchema = {
	type: 'object',
	properties: {
		fileId: {
			type: 'string',
			minLength: 1,
			description: 'The ID of the file, as in `file._id` or `files[]._id` of a message. `files` also lists the thumbnail of an image.',
		},
	},
	required: ['fileId'],
	additionalProperties: false,
};

const validateReadFileArgs = ajv.compile<{ fileId: string }>(readFileSchema);

const readFile: McpLocalTool = {
	name: 'read_file',
	description: `Read a file sent to a room the user can access, such as a message attachment. An image is returned as an image, a text file as text, and any other file as a base64 resource. The file can have up to ${READ_FILE_MAX_SIZE_MIB} MiB. For a large image, read its thumbnail.`,
	inputSchema: readFileSchema,
	async call(args, { auth, responseBudget }) {
		if (!validateReadFileArgs(args)) {
			return failure('error-invalid-params', ajv.errorsText(validateReadFileArgs.errors));
		}

		const file = await Uploads.findOneById(args.fileId);

		// A temporary file is an upload no message refers to yet; only its uploader may see it.
		const isOthersTemporaryFile = Boolean(file?.expiresAt) && file?.userId !== auth.userId;
		if (!file?.rid || !file.complete || isOthersTemporaryFile || !(await canAccessRoomIdAsync(file.rid, auth.userId))) {
			return failure('error-file-not-found', 'File not found');
		}

		if (isE2EEUpload(file)) {
			return failure('error-invalid-file', 'The file is end-to-end encrypted, so the server cannot read it.');
		}

		if (file.size === undefined || file.size > READ_FILE_MAX_SIZE_MIB * MEBIBYTE) {
			return failure('error-file-too-large', `The file is too large. read_file returns files of up to ${READ_FILE_MAX_SIZE_MIB} MiB.`);
		}

		const buffer = await FileUpload.getBuffer(file);
		responseBudget?.consume(Math.ceil(buffer.length / 3) * 4);

		return {
			content: toFileToolContent(
				{ _id: file._id, name: file.name ?? file._id, type: file.type ?? 'application/octet-stream', size: file.size, rid: file.rid },
				buffer,
				settings.get<string>('Site_Url'),
			),
			isError: false,
		};
	},
};

export const FILE_TOOLS: McpLocalTool[] = [sendFile, readFile];
