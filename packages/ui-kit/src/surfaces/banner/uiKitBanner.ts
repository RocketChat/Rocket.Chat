import { createSurfaceRenderer } from '../../rendering/createSurfaceRenderer.js';
import type { BannerSurfaceLayout } from './UiKitParserBanner.js';

export const uiKitBanner = createSurfaceRenderer<BannerSurfaceLayout[number]>();
