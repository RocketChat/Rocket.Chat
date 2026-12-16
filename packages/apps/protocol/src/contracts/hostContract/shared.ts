import type { IMessage } from '@rocket.chat/apps-engine/definition/messages';
import type { IRoom } from '@rocket.chat/apps-engine/definition/rooms';
import type { IUser } from '@rocket.chat/apps-engine/definition/users';
import { z } from 'zod';

import { shaped } from '../../rpc/contract';

/** A reference to a record by its id. */
export const Ref = z.looseObject({ id: z.string() });

/** A message that carries the room and the sender. */
export const messageShape = shaped<IMessage>()({ room: Ref, sender: Ref });

/** A room checked on its id only. */
export const roomShape = shaped<IRoom>()({ id: z.string() });

/** A user checked on its id only. */
export const userShape = shaped<IUser>()({ id: z.string() });
