import type { APIRequestContext } from 'playwright-core';

import { BASE_API_URL } from '../config/constants';
import type { IUserState } from '../fixtures/userStates';

export const uploadFileFromUser = async (request: APIRequestContext, user: IUserState, rid: string, fileName: string) => {
	const headers = { 'X-Auth-Token': user.data.loginToken, 'X-User-Id': user.data._id };

	const media = await request.post(`${BASE_API_URL}/rooms.media/${rid}`, {
		headers,
		multipart: { file: { name: fileName, mimeType: 'text/plain', buffer: Buffer.from(fileName) } },
	});
	if (!media.ok()) {
		throw new Error(`rooms.media failed with ${media.status()}: ${await media.text()}`);
	}
	const { file } = await media.json();

	return request.post(`${BASE_API_URL}/rooms.mediaConfirm/${rid}/${file._id}`, { headers, data: {} });
};
