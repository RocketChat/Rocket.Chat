/**
 * The `title` of a part that renders an `svg`, whose typings leave the attribute out, to spread on the literal render
 * element.
 *
 * One of the `safeCalls` of the `rocket.chat/render-element-spread` lint rule: it never returns a `className`, so the
 * rule lets it be spread on a render element.
 */
export const pickSvgTitle = ({ title }: { title?: string }): { title?: string } => (title === undefined ? {} : { title });
