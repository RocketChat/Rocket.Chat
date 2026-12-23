import type { IUpload } from '@rocket.chat/core-typings';

import { parseMatrixMediaUri } from '../../../../../lib/matrixMedia';

export function isMatrixMediaUpload(file: IUpload, mrid: string): boolean {
	const meta = file.federation;
	if (!meta?.encrypted || meta.mrid !== mrid || !/^[a-f0-9]{32}$/.test(meta.mediaId)) return false;
	const uri = parseMatrixMediaUri(meta.mxcUri);
	return Boolean(
		uri &&
		uri.serverName === meta.serverName &&
		uri.mediaId === meta.mediaId &&
		file.name === `${meta.mediaId}.bin` &&
		file.type === 'application/octet-stream' &&
		file.size &&
		file.size > 0 &&
		Number.isSafeInteger(file.size) &&
		!file.description &&
		!file.encryption &&
		!file.content &&
		!file.hashes,
	);
}
