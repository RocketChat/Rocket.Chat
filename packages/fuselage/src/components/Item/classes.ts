/** A part's own classes followed by the consumer's. */
export const joinClasses = (own: string, className: string | undefined) => (className ? `${own} ${className}` : own);
