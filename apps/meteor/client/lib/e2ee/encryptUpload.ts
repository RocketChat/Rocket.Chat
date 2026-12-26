import { encryptFile } from '@rocket.chat/ddp-client/e2ee';

import { createLogger } from './logger';

const log = createLogger('E2E');

/** Resolves to `undefined` when the file cannot be encrypted. */
export const encryptUpload = async (file: File) => {
	const original = await file.arrayBuffer();

	try {
		const { bytes, name, key, iv, hash } = await encryptFile(original, file.name);
		return { file: new File([bytes], name), key, iv, type: file.type, hash };
	} catch (error) {
		log.span('encryptUpload').set('error', error).error('Error encrypting file');
	}
};
