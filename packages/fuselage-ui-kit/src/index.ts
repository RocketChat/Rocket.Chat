export * from './hooks/useUiKitState';
export * from './contexts/UiKitContext';
export * from './surfaces';
export { UiKitComponent } from './utils/UiKitComponent';
export { extractInitialStateFromLayout } from './utils/extractInitialStateFromLayout';
/**
 * For hosts that draw a full-iframe view (`ContextualBarView.iframe`) outside the block list. Render it inside a
 * `UiKitContext` provider for the view, with `context={BlockContext.BLOCK}`, `index={0}` and the surface's parser as
 * `surfaceRenderer`; pass `fill` to make the frame take the height of its container.
 */
export { default as IframeBlock } from './blocks/IframeBlock';
export type { IframeBlockProps } from './blocks/IframeBlock';
