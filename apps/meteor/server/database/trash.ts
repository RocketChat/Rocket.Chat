import { getDb, TrashRaw } from '@rocket.chat/models';

import './connection';

export const trash = new TrashRaw(getDb());
