import type { ReactNode } from 'react';

export type WrappingOptionLabelProps = {
	children: ReactNode;
};

/**
 * An option's label that wraps onto more lines instead of being cut, for long names such as departments.
 */
const WrappingOptionLabel = ({ children }: WrappingOptionLabelProps) => <span style={{ whiteSpace: 'normal' }}>{children}</span>;

export default WrappingOptionLabel;
