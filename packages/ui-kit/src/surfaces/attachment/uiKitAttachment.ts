import { createSurfaceRenderer } from '../../rendering/createSurfaceRenderer.js';
import type { AttachmentSurfaceLayout } from './UiKitParserAttachment.js';

export const uiKitAttachment = createSurfaceRenderer<AttachmentSurfaceLayout[number]>();
