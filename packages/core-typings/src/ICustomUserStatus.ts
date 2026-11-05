import type * as z from 'zod';

import { IRocketChatRecordSchema } from './IRocketChatRecord.js';
import { IUserStatusSchema } from './IUserStatus.js';

export const ICustomUserStatusSchema = IRocketChatRecordSchema.extend(IUserStatusSchema.shape);

export type ICustomUserStatus = z.infer<typeof ICustomUserStatusSchema>;
