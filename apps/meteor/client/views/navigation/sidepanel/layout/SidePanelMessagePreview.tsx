import type { ReactNode } from 'react';

export type SidePanelMessagePreviewProps = {
	children: ReactNode;
};

/**
 * The last message of a side panel item, as plain text without the message body's styles.
 */
const SidePanelMessagePreview = ({ children }: SidePanelMessagePreviewProps) => <span className='message-body--unstyled'>{children}</span>;

export default SidePanelMessagePreview;
