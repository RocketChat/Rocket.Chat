import * as z from 'zod';

import { ConfirmationDialogSchema } from './ConfirmationDialog.js';
import { InputElementDispatchActionSchema } from './InputElementDispatchAction.js';

export const actionableShape = {
	appId: z.string(),
	blockId: z.string(),
	actionId: z.string(),
	confirm: ConfirmationDialogSchema.optional(),
	dispatchActionConfig: z.array(InputElementDispatchActionSchema).optional(),
};
