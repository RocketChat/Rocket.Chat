export type ToolContent =
	| { type: 'text'; text: string }
	| { type: 'image'; data: string; mimeType: string }
	| { type: 'resource'; resource: { uri: string; mimeType: string; blob: string } };

export type FileDetails = { _id: string; name: string; type: string; size: number; rid: string };

const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

const isTextType = (type: string): boolean =>
	type.startsWith('text/') || /^application\/(json|xml|javascript|x-yaml|yaml|x-sh|sql)$/.test(type) || /\+(json|xml)$/.test(type);

/** Turns a file into content an MCP client can show: an image, text, or a binary resource, after a text block with the file's details. */
export const toFileToolContent = (file: FileDetails, content: Buffer, siteUrl: string): ToolContent[] => {
	const details: ToolContent = { type: 'text', text: JSON.stringify({ file }) };

	if (IMAGE_TYPES.has(file.type)) {
		return [details, { type: 'image', data: content.toString('base64'), mimeType: file.type }];
	}

	if (isTextType(file.type)) {
		return [details, { type: 'text', text: content.toString('utf8') }];
	}

	const uri = new URL(`file-upload/${file._id}/${encodeURIComponent(file.name)}`, siteUrl.endsWith('/') ? siteUrl : `${siteUrl}/`).href;
	return [details, { type: 'resource', resource: { uri, mimeType: file.type, blob: content.toString('base64') } }];
};
