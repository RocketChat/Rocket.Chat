import * as z from 'zod';

export const InputElementDispatchActionSchema = z.enum(['on_character_entered', 'on_item_selected', 'on_enter_pressed']);

export type InputElementDispatchAction = z.infer<typeof InputElementDispatchActionSchema>;
