import { createSurfaceRenderer } from '../../rendering/createSurfaceRenderer.js';
import type { MessageSurfaceLayout } from './UiKitParserMessage.js';

export const uiKitMessage = createSurfaceRenderer<MessageSurfaceLayout[number]>();
