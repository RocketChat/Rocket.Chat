import * as z from 'zod';

import { MarkdownSchema } from './text/Markdown.js';
import { PlainTextSchema } from './text/PlainText.js';

export const TextObjectSchema = z.discriminatedUnion('type', [PlainTextSchema, MarkdownSchema]);

export type TextObject = z.infer<typeof TextObjectSchema>;
