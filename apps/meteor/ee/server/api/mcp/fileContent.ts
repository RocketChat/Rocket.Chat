import { isRecord } from '@rocket.chat/tools';

export const FILE_CONTENT_TOOL_PATH = '/api/v1/rooms.getFile';

export type ToolContent =
	| { type: 'text'; text: string }
	| { type: 'image'; data: string; mimeType: string }
	| { type: 'resource'; resource: { uri: string; mimeType?: string; blob: string } };

type FileContentBody = {
	file: { _id: string; name: string; type?: string; size: number; rid: string };
	content: string;
};

const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

const isTextType = (type: string): boolean =>
	type.startsWith('text/') || /^application\/(json|xml|javascript|x-yaml|yaml|x-sh|sql)$/.test(type) || /\+(json|xml)$/.test(type);

const isFileContentBody = (body: unknown): body is FileContentBody =>
	isRecord(body) &&
	typeof body.content === 'string' &&
	isRecord(body.file) &&
	typeof body.file._id === 'string' &&
	typeof body.file.name === 'string';

/** Turns a file read with `rooms.getFile` into content an MCP client can show: an image, text, or a binary resource, after a text block with the file's details. */
export const toFileToolContent = (body: unknown, siteUrl: string): ToolContent[] | undefined => {
	if (!isFileContentBody(body)) {
		return undefined;
	}

	const { file, content } = body;
	const type = file.type ?? 'application/octet-stream';
	const details: ToolContent = { type: 'text', text: JSON.stringify({ file }) };

	if (IMAGE_TYPES.has(type)) {
		return [details, { type: 'image', data: content, mimeType: type }];
	}

	if (isTextType(type)) {
		return [details, { type: 'text', text: Buffer.from(content, 'base64').toString('utf8') }];
	}

	const uri = new URL(`file-upload/${file._id}/${encodeURIComponent(file.name)}`, siteUrl.endsWith('/') ? siteUrl : `${siteUrl}/`).href;
	return [details, { type: 'resource', resource: { uri, mimeType: type, blob: content } }];
};
