import type { IUpload } from '@rocket.chat/core-typings';
import { Uploads } from '@rocket.chat/models';

import { FileUpload } from './lib/FileUpload';
import { omit } from '../../../../lib/utils/omit';

const TEMPORARY_UPLOAD_LIFETIME_HOURS = 24;

export type TemporaryUploadDetails = Required<Pick<IUpload, 'rid' | 'userId' | 'name' | 'type' | 'size'>> & Pick<IUpload, 'content'>;

/**
 * Stores a file a user sends to a room, once the workspace upload rules accept it. The upload stays temporary, and expires,
 * until `postUploadAsMessage` posts it.
 *
 * `data` is the file's bytes, or the path of a temporary file holding them, which the store takes over.
 */
export const storeTemporaryUpload = async (details: TemporaryUploadDetails, data: Buffer | string): Promise<IUpload> => {
	const expiresAt = new Date();
	expiresAt.setHours(expiresAt.getHours() + TEMPORARY_UPLOAD_LIFETIME_HOURS);

	const upload = await FileUpload.getStore('Uploads').insert({ ...details, expiresAt }, data);

	await Uploads.updateFileComplete(upload._id, details.userId, omit(upload, '_id'));

	return upload;
};
