import { getDb, TrashRaw } from '@rocket.chat/models';

export const trash = new TrashRaw(getDb());
