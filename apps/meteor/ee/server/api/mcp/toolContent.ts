import type { McpTool } from './catalog';

export type ToolContent =
	| { type: 'text'; text: string }
	| { type: 'image'; data: string; mimeType: string }
	| { type: 'resource'; resource: { uri: string; mimeType: string; blob: string } };

type FileBody = {
	file: { _id: string; name?: string; type?: string; size: number; rid?: string; url?: string };
	content: string;
};

// Why a file is returned as itself: ../../../../../../docs/features/mcp-server.md#reading-files
const FILE_ROUTES = new Set(['/api/v1/rooms.getFile']);

const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

const TEXT_TYPES = new Set([
	'application/javascript',
	'application/json',
	'application/sql',
	'application/x-sh',
	'application/x-yaml',
	'application/xml',
	'application/yaml',
]);

const isTextType = (type: string): boolean =>
	type.startsWith('text/') || TEXT_TYPES.has(type) || type.endsWith('+json') || type.endsWith('+xml');

const isFileBody = (body: unknown): body is FileBody => {
	if (!body || typeof body !== 'object') {
		return false;
	}

	const { file, content } = body as Partial<FileBody>;
	return typeof content === 'string' && Boolean(file) && typeof file === 'object' && typeof file._id === 'string';
};

const decodeUtf8 = (base64: string): string | undefined => {
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(base64, 'base64'));
	} catch {
		return undefined;
	}
};

const asJson = (body: unknown): ToolContent[] => [{ type: 'text', text: JSON.stringify(body) }];

/**
 * Presents a tool's REST response as MCP content: a file as an image, as text or as an embedded resource, after its
 * details, so the model sees the file itself; any other response as its JSON.
 */
export const toToolContent = (tool: Pick<McpTool, 'path'>, ok: boolean, body: unknown): ToolContent[] => {
	if (!ok || !FILE_ROUTES.has(tool.path) || !isFileBody(body)) {
		return asJson(body);
	}

	const { file, content } = body;
	const mimeType = file.type?.split(';')[0].trim().toLowerCase() || 'application/octet-stream';
	const details: ToolContent = { type: 'text', text: JSON.stringify({ file }) };

	if (IMAGE_TYPES.has(mimeType)) {
		return [details, { type: 'image', data: content, mimeType }];
	}

	const text = isTextType(mimeType) ? decodeUtf8(content) : undefined;
	if (text !== undefined) {
		return [details, { type: 'text', text }];
	}

	if (file.url) {
		return [details, { type: 'resource', resource: { uri: file.url, mimeType, blob: content } }];
	}

	return asJson(body);
};
