import type { IMatrixRTCOpenIdToken } from '@rocket.chat/core-typings';

import type { IBaseModel } from './IBaseModel.js';

export interface IMatrixRTCOpenIdTokensModel extends IBaseModel<IMatrixRTCOpenIdToken> {
	/** Keeps an issued token, by its hash, until it expires. */
	insertToken(token: IMatrixRTCOpenIdToken): Promise<void>;

	/** An issued token, by its hash, while it has not expired at `now`. */
	findOneUnexpiredById(_id: IMatrixRTCOpenIdToken['_id'], now?: Date): Promise<IMatrixRTCOpenIdToken | null>;
}
