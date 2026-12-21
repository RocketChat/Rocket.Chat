import AttachmentSurface from './AttachmentSurface';
import BannerSurface from './BannerSurface';
import { BannerSurfaceRenderer } from './BannerSurfaceRenderer';
import ContextualBarSurface from './ContextualBarSurface';
import { ContextualBarSurfaceRenderer } from './ContextualBarSurfaceRenderer';
import { createSurfaceRenderer } from './createSurfaceRenderer';
import { FuselageSurfaceRenderer, renderTextObject } from './FuselageSurfaceRenderer';
import ModalSurface from './ModalSurface';
import { ModalSurfaceRenderer } from './ModalSurfaceRenderer';
import { Surface } from './Surface';
import { UiKitMessage, messageParser } from './UiKitMessage';

export const bannerParser = new BannerSurfaceRenderer();
export const modalParser = new ModalSurfaceRenderer();
export const contextualBarParser = new ContextualBarSurfaceRenderer();

export const UiKitBanner = createSurfaceRenderer(BannerSurface, bannerParser);
/** Blocks inside a part of a message, such as an attachment: the message's rendering without its own spacing and width. */
export const UiKitAttachment = createSurfaceRenderer(AttachmentSurface, messageParser);
export const UiKitModal = createSurfaceRenderer(ModalSurface, modalParser);
export const UiKitContextualBar = createSurfaceRenderer(ContextualBarSurface, contextualBarParser);

export { UiKitMessage, messageParser, createSurfaceRenderer, Surface, FuselageSurfaceRenderer, renderTextObject };
