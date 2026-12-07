import { TrashRaw } from '@rocket.chat/models';

import { db } from './utils';

export const trash = new TrashRaw(db);
