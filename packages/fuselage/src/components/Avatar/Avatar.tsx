import type { AvatarContract } from './Avatar.contract.js';
import AvatarContainer from './AvatarContainer.js';
import AvatarImage from './AvatarImage.js';
import type { WebImageProps } from '../../types/WebTriggerProps.js';

export type { AvatarSize } from './AvatarContainer.contract.js';

/** The `className` goes on the container, every other attribute on the image. */
export type AvatarProps = WebImageProps<AvatarContract>;

const Avatar = ({ className, ...image }: AvatarProps) => (
	<AvatarContainer size={image.size ?? 'x36'} className={className}>
		<AvatarImage {...image} />
	</AvatarContainer>
);

export default Avatar;
