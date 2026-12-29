import type { IRoom } from '@rocket.chat/core-typings';

import { getMatrixHost } from './host.js';

export const matrixMediaLimit = () => getMatrixHost().getMediaLimit();

export const isPrivateMatrixRoom = (room: IRoom) => room.federated === true && (room.t === 'd' || room.t === 'p');
