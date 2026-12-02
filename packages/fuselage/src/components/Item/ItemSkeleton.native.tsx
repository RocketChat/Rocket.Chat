import type { AvatarProps } from '../Avatar';
import { Skeleton } from '../Skeleton';
import type { ItemProps } from './Item';
import Item from './Item';
import ItemContent from './ItemContent';
import ItemDescription from './ItemDescription';
import ItemMedia from './ItemMedia';
import ItemTitle from './ItemTitle';

export type ItemSkeletonProps = Pick<ItemProps, 'is' | 'inset'> & {
	mediaSize?: AvatarProps['size'];
	description?: boolean;
};

const ItemSkeleton = ({ is, inset, mediaSize = 'x20', description = false }: ItemSkeletonProps) => (
	<Item is={is} inset={inset} aria-hidden>
		<ItemMedia>
			<Skeleton variant='rect' width={mediaSize} height={mediaSize} />
		</ItemMedia>
		<ItemContent>
			<ItemTitle>
				<Skeleton variant='text' width='60%' />
			</ItemTitle>
			{description && (
				<ItemDescription>
					<Skeleton variant='text' width='40%' />
				</ItemDescription>
			)}
		</ItemContent>
	</Item>
);

export default ItemSkeleton;
