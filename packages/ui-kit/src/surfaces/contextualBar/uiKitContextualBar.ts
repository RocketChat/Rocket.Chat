import { createSurfaceRenderer } from '../../rendering/createSurfaceRenderer.js';
import type { ContextualBarSurfaceLayout } from './UiKitParserContextualBar.js';

export const uiKitContextualBar = createSurfaceRenderer<ContextualBarSurfaceLayout[number]>();
