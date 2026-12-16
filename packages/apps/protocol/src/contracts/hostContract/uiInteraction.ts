import type { IUIKitInteraction } from '@rocket.chat/apps-engine/definition/uikit';
import type { IUser } from '@rocket.chat/apps-engine/definition/users';
import { z } from 'zod';

import { request, shaped, type } from '../../rpc/contract';

const userShape = shaped<IUser>()({ id: z.string() });

/** The interaction type is checked on being text: the client reads its value. */
const interactionType = z.custom<IUIKitInteraction['type']>((value) => typeof value === 'string');

const interactionShape = shaped<IUIKitInteraction>()({ type: interactionType });

/** The UiKit surfaces that an app opens, changes and closes for a user. */
export const uiInteraction = {
	notifyUser: request({
		input: z.strictObject({ user: userShape, interaction: interactionShape }),
		output: type<void>(),
	}),
};
