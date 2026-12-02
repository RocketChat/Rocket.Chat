import type { HTMLAttributes } from 'react';

import ItemMedia from '../Item/ItemMedia';

export type MessageLeftContainerProps = Omit<HTMLAttributes<HTMLDivElement>, 'is'>;

// 40 = line-height(h5) + line-height(p2) = 20 + 20; matches Messages.styles.scss:32
const MessageLeftContainer = ({ className: _className, ...props }: MessageLeftContainerProps) => (
	<ItemMedia {...props} minHeight={40} />
);

export default MessageLeftContainer;
