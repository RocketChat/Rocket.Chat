import type * as z from 'zod';

import { IRocketChatRecordSchema } from './IRocketChatRecord';
import { IUserStatusSchema } from './IUserStatus';

export const ICustomUserStatusSchema = IRocketChatRecordSchema.extend(IUserStatusSchema.shape);

export type ICustomUserStatus = z.infer<typeof ICustomUserStatusSchema>;
