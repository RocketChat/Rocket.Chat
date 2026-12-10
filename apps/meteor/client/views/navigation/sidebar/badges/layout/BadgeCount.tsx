export type BadgeCountProps = {
	children: number;
};

/**
 * The number a badge shows, hidden from assistive technology, which reads the badge's label instead.
 */
const BadgeCount = ({ children }: BadgeCountProps) => <span aria-hidden>{children}</span>;

export default BadgeCount;
