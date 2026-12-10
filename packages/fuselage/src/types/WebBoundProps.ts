import type {
	AllHTMLAttributes,
	AnchorHTMLAttributes,
	ButtonHTMLAttributes,
	DOMAttributes,
	FieldsetHTMLAttributes,
	FormHTMLAttributes,
	HTMLAttributes,
	ImgHTMLAttributes,
	LabelHTMLAttributes,
	Ref,
	RefAttributes,
	TrackHTMLAttributes,
} from 'react';

import type { ElementProps } from './ElementProps.js';
import type { WebLinkAttributes, WebPressAlias, WebProps } from './WebAttributes.js';
import type { PositionStyle } from '../helpers/pickPositionStyle.js';
import type { WebInteractionHandlers } from '../helpers/pickWebInteractionHandlers.js';

// A frame module names no DOM type, so the props of each element a part renders are bound here.

/**
 * A container contract as the web renders it: besides the web attributes it takes the handlers a consumer hangs on a
 * region to follow the pointer, the focus and the keys inside it. A container has no press of its own, so `onClick` is
 * the plain DOM handler here and not an alias of `onPress`.
 */
type WebContainerProps<TContract, TElement extends Element> = WebProps<TContract, TElement> &
	WebInteractionHandlers<TElement> &
	Pick<HTMLAttributes<TElement>, 'title' | 'tabIndex' | 'onClick'>;

export type WebDivProps<TContract> = WebContainerProps<TContract, HTMLDivElement>;
/** The scroll handler a `Box` that renders the part, or a `Scrollable` around it, hands the element that scrolls. */
export type WebScrollHandler = Pick<DOMAttributes<HTMLDivElement>, 'onScroll'>;
/**
 * A `div` container a positioner such as `Position` may place: it also takes where the positioner puts it and the end of
 * the animation it runs on it.
 */
export type WebPositionedDivProps<TContract> = WebDivProps<TContract> &
	Pick<DOMAttributes<HTMLDivElement>, 'onAnimationEnd'> & {
		/** Where a positioner places the element: no other key reaches it. */
		style?: PositionStyle;
	};
/**
 * A `div` container a toolbar hook drives: it also takes the capture handlers that move the focus between its items with
 * the arrow keys.
 */
export type WebToolbarDivProps<TContract> = WebDivProps<TContract> &
	Pick<DOMAttributes<HTMLDivElement>, 'onKeyDownCapture' | 'onFocusCapture' | 'onBlurCapture'>;
export type WebSpanProps<TContract> = WebContainerProps<TContract, HTMLSpanElement>;
/** For the sectioning elements, which have no interface of their own: `nav`, `footer`, `section`. */
export type WebSectionProps<TContract> = WebContainerProps<TContract, HTMLElement>;

/** A pressable `div`: its press comes through `onPress`, with `onClick` as the deprecated alias. */
export type WebPressableDivProps<TContract> = WebProps<TContract, HTMLDivElement> &
	WebPressAlias<HTMLDivElement> &
	WebInteractionHandlers<HTMLDivElement> &
	Pick<HTMLAttributes<HTMLDivElement>, 'tabIndex'>;

/** An action contract rendered as an `a`: where it goes, the press alias and the handlers a trigger hands it. */
export type WebAnchorProps<TContract> = WebProps<TContract, HTMLAnchorElement> &
	WebLinkAttributes &
	WebPressAlias<HTMLAnchorElement> &
	WebInteractionHandlers<HTMLAnchorElement> &
	Pick<AnchorHTMLAttributes<HTMLAnchorElement>, 'target' | 'download' | 'title' | 'tabIndex'>;

/** An action contract rendered as a `button`: the press alias, the handlers a trigger hands it, and its form name and value. */
export type WebButtonProps<TContract> = WebProps<TContract, HTMLButtonElement> &
	WebPressAlias<HTMLButtonElement> &
	WebInteractionHandlers<HTMLButtonElement> &
	Pick<ButtonHTMLAttributes<HTMLButtonElement>, 'title' | 'name' | 'value' | 'tabIndex' | 'disabled'>;

/** The elements the field of an input box renders as. */
export type WebFieldElement = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
/**
 * Every attribute of a field's element but `style` and the names `Box` reads as styling props (`size` among them, which a
 * field takes as `htmlSize`): forms and field libraries hand a field more of them than a part could name.
 */
export type WebFieldAttributes<TElement extends WebFieldElement> = Omit<ElementProps<TElement, AllHTMLAttributes<TElement>>, 'style'>;
export type WebInputRef = Ref<HTMLInputElement>;
export type WebDivRef = Ref<HTMLDivElement>;
export type WebButtonRef = Ref<HTMLButtonElement>;
export type WebOListRef = Ref<HTMLOListElement>;
export type WebSelectRef = Ref<HTMLSelectElement>;
export type WebTextAreaRef = Ref<HTMLTextAreaElement>;
/** Every attribute of the `label` an input box wraps its field and addons in. */
export type WebLabelAttributes = Omit<ElementProps<HTMLLabelElement, LabelHTMLAttributes<HTMLLabelElement>>, 'style'>;
/** Every attribute of a `div` placeholder. */
export type WebDivAttributes = Omit<ElementProps<HTMLDivElement>, 'style'>;
/** Every attribute of an element whose tag is the part's to choose. */
export type WebAnyElementAttributes = Omit<ElementProps<HTMLElement>, 'style'>;
/** Every attribute of the button that holds the focus of a select, whose ref a select merges with its own. */
export type WebSelectControlAttributes = Omit<ElementProps<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>, 'style' | 'ref'> &
	RefAttributes<Element>;
/** Every attribute of a `ul` but `style`, the names `Box` reads as styling props and the ones the part sets itself. */
export type WebUListAttributes = Omit<
	ElementProps<HTMLUListElement, AllHTMLAttributes<HTMLUListElement>>,
	'id' | 'role' | 'children' | 'style'
>;

/**
 * A layout container as the web renders it, whatever tag it is: every attribute of its element, the attributes of a
 * `form` and of a `fieldset`. No `style`: a frame cannot take one it does not know at build time.
 */
export type WebStackProps<TContract> = WebProps<TContract, HTMLElement> &
	Omit<HTMLAttributes<HTMLElement>, keyof TContract | 'style' | 'className' | 'children' | 'color' | 'is'> &
	Pick<FormHTMLAttributes<HTMLFormElement>, 'action' | 'method' | 'noValidate' | 'autoComplete'> &
	Pick<FieldsetHTMLAttributes<HTMLFieldSetElement>, 'disabled' | 'name' | 'form'>;

/**
 * A contract as a web renderer that is a `button` taking the whole attribute set of its element takes it, with the
 * deprecated press alias. No `style`: a frame cannot take one it does not know at build time.
 */
export type WebFullButtonProps<TContract> = WebProps<TContract, HTMLButtonElement> &
	WebPressAlias<HTMLButtonElement> &
	Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof TContract | 'style' | 'className' | 'children' | 'color' | 'onClick'>;

/**
 * A `span` part as the web renders it, taking the whole attribute set of its element. No `style`: a frame cannot take
 * one it does not know at build time.
 */
export type WebFullSpanProps<TContract> = WebProps<TContract, HTMLSpanElement> &
	Omit<HTMLAttributes<HTMLSpanElement>, keyof TContract | 'style' | 'className' | 'children' | 'color'>;
/** Every attribute of the surface a dropdown renders but its content, `style` and `color`, with a ref to it. */
export type WebDropdownSurfaceAttributes = Omit<HTMLAttributes<HTMLElement>, 'children' | 'style' | 'color'> & RefAttributes<HTMLElement>;

/**
 * A tooltip as the web renders it: the handlers a trigger hangs on it to keep it open, the end of the animation a
 * positioner runs on it, and where the positioner places it.
 */
export type WebTooltipProps<TContract> = WebProps<TContract, HTMLElement> &
	WebInteractionHandlers<HTMLElement> &
	Pick<DOMAttributes<HTMLElement>, 'onAnimationEnd'> & {
		title?: string;
		/** Where a positioner such as `Position` places the tooltip: no other key reaches it. */
		style?: PositionStyle;
	};
/** Every attribute of a part's element but `style`, which a frame cannot take, for a part whose consumers hand it any of them. */
type WebEveryAttribute<TElement extends Element, TAttributes> = Omit<TAttributes, 'style'> & RefAttributes<TElement>;
/** Every attribute of a `div` but `style`, the `Box` styling names included. */
export type WebEveryDivAttribute = WebEveryAttribute<HTMLDivElement, HTMLAttributes<HTMLDivElement>>;
/** Every attribute of a `span` but `style`. */
export type WebEverySpanAttribute = WebEveryAttribute<HTMLSpanElement, HTMLAttributes<HTMLSpanElement>>;
/** Every attribute of a part that is a `span` or, with an address, an `a`, but `style`. */
export type WebEverySpanOrAnchorAttribute = WebEveryAttribute<
	HTMLSpanElement | HTMLAnchorElement,
	HTMLAttributes<HTMLSpanElement> & AnchorHTMLAttributes<HTMLAnchorElement>
>;
/** Every attribute of an `img` but `style`. */
export type WebEveryImageAttribute = WebEveryAttribute<HTMLImageElement, ImgHTMLAttributes<HTMLImageElement>>;
export type WebAnchorRef = Ref<HTMLAnchorElement>;
/** The attributes of the captions `track` a media player renders. */
export type WebTrackAttributes = TrackHTMLAttributes<HTMLTrackElement>;
