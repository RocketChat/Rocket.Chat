import { Avatar, type AvatarProps } from '../Avatar/index.js';

export type ModalThumbProps = AvatarProps;

const ModalThumb = (props: ModalThumbProps) => (
	<div className='rcx-box rcx-box--full'>
		<Avatar size='x28' {...props} />
	</div>
);

export default ModalThumb;
