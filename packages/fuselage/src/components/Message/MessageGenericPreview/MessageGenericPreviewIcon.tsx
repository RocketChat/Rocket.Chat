import { Box } from '../../Box';
import { Icon, type IconProps } from '../../Icon';

export type MessageGenericPreviewIconProps = Omit<IconProps, 'color'> & {
	type: string;
};

const MessageGenericPreviewIcon = ({ name = 'attachment-file', size = 32, type = 'file' }: MessageGenericPreviewIconProps) => (
	<Box
		className='rcx-message-generic-preview__icon'
		is='div'
		flexDirection='column'
		justifyContent='center'
		alignItems='center'
		flexShrink={0}
		alignSelf='center'
		width='x48'
		height='x52'
		marginInlineStart='x16'
		marginBlockStart='x12'
		marginBlockEnd='x12'
		borderRadius='medium'
		backgroundColor='surface-neutral'
	>
		<Icon name={name} size={size} />
		<Box className='rcx-message-generic-preview__icon-title' is='span' fontScale='micro' color='default' withTruncatedText maxWidth='x40'>
			{type}
		</Box>
	</Box>
);

export default MessageGenericPreviewIcon;
