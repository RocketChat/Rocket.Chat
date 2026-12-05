import type { ReactNode } from 'react';

export type ExternalFramePanelProps = {
	children: ReactNode;
};

/**
 * The panel that an external app's frame fills, over the room's side panel.
 */
const ExternalFramePanel = ({ children }: ExternalFramePanelProps) => <div className='flex-nav'>{children}</div>;

export default ExternalFramePanel;
