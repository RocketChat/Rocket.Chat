import { Attachment, EncryptedAttachment, initAsync } from '@matrix-org/matrix-sdk-crypto-wasm';

import {
	BINARY,
	encryptionInfo,
	inspectMatrixUpload,
	mediaUri,
	object,
	parseMatrixMedia,
	VOICE,
	type MatrixMediaContent,
} from './MatrixMediaContent.js';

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
