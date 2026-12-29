import { createSurfaceRenderer } from '../../rendering/createSurfaceRenderer.js';
import type { ModalSurfaceLayout } from './UiKitParserModal.js';

export const uiKitModal = createSurfaceRenderer<ModalSurfaceLayout[number]>();
