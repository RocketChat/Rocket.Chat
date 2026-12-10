import Contextualbar, { type ContextualbarProps } from './Contextualbar.js';
import ContextualbarHeader from './ContextualbarHeader.js';
import ContextualbarSkeletonContent from './ContextualbarSkeletonContent.js';
import { Skeleton } from '../Skeleton/index.js';

export type ContextualbarSkeletonProps = ContextualbarProps;

const ContextualbarSkeleton = (props: ContextualbarSkeletonProps) => (
	<Contextualbar {...props}>
		<ContextualbarHeader>
			<Skeleton width='100%' />
		</ContextualbarHeader>
		<ContextualbarSkeletonContent />
	</Contextualbar>
);

export default ContextualbarSkeleton;
