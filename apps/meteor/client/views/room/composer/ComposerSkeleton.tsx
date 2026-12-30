import { MessageComposerSkeleton } from '@rocket.chat/ui-composer';

import ComposerStatusRow from './layout/ComposerStatusRow';

const ComposerSkeleton = () => {
	return (
		<>
			<MessageComposerSkeleton />
			<ComposerStatusRow />
		</>
	);
};

export default ComposerSkeleton;
