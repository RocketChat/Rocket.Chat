import type { ReactNode } from 'react';

import { Surface } from './Surface';

export type AttachmentSurfaceProps = {
	children?: ReactNode;
};

const AttachmentSurface = ({ children }: AttachmentSurfaceProps) => <Surface type='attachment'>{children}</Surface>;

export default AttachmentSurface;
