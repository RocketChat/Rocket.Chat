import { Attachment, EncryptedAttachment, initAsync } from '@matrix-org/matrix-sdk-crypto-wasm';

import { isMatrixMediaSizeAllowed, parseMatrixMediaUri } from '../../../../lib/matrixMedia';

const BINARY = 'application/octet-stream';
const VOICE = 'org.matrix.msc3245.voice';
type PreviewType = 'm.image' | 'm.audio' | 'm.video';
const PREVIEW_TYPES: Partial<Record<string, PreviewType>> = {
	'image/avif': 'm.image',
	'image/gif': 'm.image',
	'image/jpeg': 'm.image',
	'image/png': 'm.image',
	'image/webp': 'm.image',
	'audio/aac': 'm.audio',
	'audio/flac': 'm.audio',
	'audio/mp4': 'm.audio',
	'audio/mpeg': 'm.audio',
	'audio/ogg': 'm.audio',
	'audio/wav': 'm.audio',
	'audio/webm': 'm.audio',
	'audio/x-m4a': 'm.audio',
	'audio/x-wav': 'm.audio',
	'video/webm': 'm.video',
};

export class MatrixMediaError extends Error {
	constructor() {
		super('Unsupported Matrix attachment');
	}
}

type EncryptionInfo = {
	v: 'v2';
	key: { kty: 'oct'; alg: 'A256CTR'; ext: true; key_ops: ['encrypt', 'decrypt']; k: string };
	iv: string;
	hashes: { sha256: string };
};

export type MatrixMediaContent = {
	msgtype: 'm.file' | PreviewType;
	body: string;
	filename: string;
	info: { mimetype: string; size: number };
	file: EncryptionInfo & { url: string };
	[VOICE]?: Record<string, never>;
};

function object(value: unknown): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) throw new MatrixMediaError();
	return value as Record<string, unknown>;
}

function mediaUri(value: unknown): string {
	if (typeof value !== 'string' || !parseMatrixMediaUri(value)) throw new MatrixMediaError();
	return value;
}

function filename(value: unknown): string {
	if (
		typeof value !== 'string' ||
		value.length > 255 ||
		!value.trim() ||
		/^\.{1,2}$/.test(value.trim()) ||
		/[\\/\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(value)
	)
		throw new MatrixMediaError();
	return value;
}

function mediaInfo(type: unknown, size: unknown, limit: number): MatrixMediaContent['info'] {
	if (typeof size !== 'number' || !isMatrixMediaSizeAllowed(size, limit)) {
		throw new MatrixMediaError();
	}
	if (typeof type !== 'string' || type.length > 255 || !/^[\x20-\x7e]+$/.test(type)) throw new MatrixMediaError();
	const mimetype = type.split(';', 1)[0].trim().toLowerCase();
	if (!/^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/.test(mimetype)) throw new MatrixMediaError();
	return { mimetype, size };
}

function mediaType(name: string, mime: string): MatrixMediaContent['msgtype'] {
	// Browsers can omit or mislabel the MIME type. Known unsupported media must not become generic downloads.
	const preview = PREVIEW_TYPES[mime];
	const trimmed = name.trimEnd();
	if (
		/\.(?:3gp[p2]?|avi|flv|m4v|mkv|mov|mpe?g|ogv|qt|svgz?|wma|wmv)$/i.test(trimmed) ||
		(/\.mp4$/i.test(trimmed) && mime !== 'audio/mp4') ||
		(/\.webm$/i.test(trimmed) && mime !== 'video/webm' && mime !== 'audio/webm') ||
		(!preview && /^(?:audio|image|video)\//.test(mime))
	)
		throw new MatrixMediaError();
	return preview ?? 'm.file';
}

export function inspectMatrixUpload(file: File, voice: boolean, limit: number) {
	const name = filename(file.name);
	const info = mediaInfo(file.type || BINARY, file.size, limit);
	const msgtype = mediaType(name, info.mimetype);
	if (voice && msgtype !== 'm.audio') throw new MatrixMediaError();
	return { name, info, msgtype };
}

function encryptionInfo(file: Record<string, unknown>): EncryptionInfo {
	const { v, iv } = file;
	const { kty, alg, ext, key_ops, k } = object(file.key);
	const { sha256 } = object(file.hashes);
	// Matrix v2 uses unpadded base64url for the JWK only. The low 64 bits of the counter must start at zero.
	if (
		v !== 'v2' ||
		kty !== 'oct' ||
		alg !== 'A256CTR' ||
		ext !== true ||
		!Array.isArray(key_ops) ||
		key_ops.length !== 2 ||
		!key_ops.includes('encrypt') ||
		!key_ops.includes('decrypt') ||
		typeof k !== 'string' ||
		!/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(k) ||
		typeof sha256 !== 'string' ||
		!/^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]$/.test(sha256) ||
		typeof iv !== 'string' ||
		!/^[A-Za-z0-9+/]{10}[AEIMQUYcgkosw048]A{11}$/.test(iv)
	)
		throw new MatrixMediaError();
	return { v, iv, hashes: { sha256 }, key: { kty, alg, ext, k, key_ops: ['encrypt', 'decrypt'] } };
}

/** Retain only the authenticated message fields needed to identify and open one encrypted file. */
export function parseMatrixMedia(raw: unknown): MatrixMediaContent {
	const content = object(raw);
	const { body } = content;
	const metadata = object(content.info);
	const file = object(content.file);
	if ('url' in content || 'thumbnail_url' in content || 'url' in metadata || 'thumbnail_url' in metadata) {
		throw new MatrixMediaError();
	}
	// A lower transfer limit must not hide a historical attachment or its caption.
	const info = mediaInfo(metadata.mimetype, metadata.size, -1);
	const name = filename('filename' in content ? content.filename : body);
	const allowed = mediaType(name, info.mimetype);
	const msgtype = content.msgtype === 'm.file' ? 'm.file' : allowed;
	if (msgtype !== content.msgtype) throw new MatrixMediaError();
	if (typeof body !== 'string' || !body.trim() || body.length > 4096) throw new MatrixMediaError();
	const voice = VOICE in content;
	if (voice && (msgtype !== 'm.audio' || Object.keys(object(content[VOICE])).length)) throw new MatrixMediaError();
	return {
		msgtype,
		body,
		filename: name,
		info,
		file: { url: mediaUri(file.url), ...encryptionInfo(file) },
		...(voice && { [VOICE]: {} }),
	};
}

async function encrypt(file: File) {
	await initAsync();
	const plaintext = new Uint8Array(await file.arrayBuffer());
	try {
		const attachment = Attachment.encrypt(plaintext);
		try {
			const json = attachment.mediaEncryptionInfo;
			if (!json) throw new Error('Missing Matrix media encryption');
			return { encryption: encryptionInfo(object(JSON.parse(json))), ciphertext: attachment.encryptedData as Uint8Array<ArrayBuffer> };
		} finally {
			attachment.free();
		}
	} finally {
		plaintext.fill(0);
	}
}

export async function prepareMatrixMedia(
	file: File,
	limit: number,
	upload: (bytes: Uint8Array<ArrayBuffer>) => Promise<string>,
	voice = false,
): Promise<MatrixMediaContent> {
	const { name, info, msgtype } = inspectMatrixUpload(file, voice, limit);
	const { encryption, ciphertext } = await encrypt(file);
	const url = mediaUri(await upload(ciphertext));
	return { msgtype, body: name, filename: name, info, file: { ...encryption, url }, ...(voice && { [VOICE]: {} }) };
}

export async function openMatrixMedia(
	media: MatrixMediaContent,
	download: (url: string, size: number) => Promise<Uint8Array>,
): Promise<Blob> {
	const { file, msgtype, info } = parseMatrixMedia(media);
	const { url, ...encryption } = file;
	const ciphertext = await download(url, info.size);
	if (ciphertext.byteLength !== info.size) throw new Error('Incorrect Matrix media size');
	await initAsync();
	const attachment = new EncryptedAttachment(ciphertext, JSON.stringify(encryption));
	try {
		const plaintext = Attachment.decrypt(attachment) as Uint8Array<ArrayBuffer>;
		try {
			return new Blob([plaintext], { type: msgtype === 'm.file' ? BINARY : info.mimetype });
		} finally {
			plaintext.fill(0);
		}
	} finally {
		attachment.free();
	}
}
