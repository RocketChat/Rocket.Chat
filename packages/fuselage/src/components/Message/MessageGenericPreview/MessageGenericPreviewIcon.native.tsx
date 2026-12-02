import { Box } from '../../Box';
import { Icon, type IconProps } from '../../Icon';

export type MessageGenericPreviewIconProps = Omit<IconProps, 'color'> & {
	type: string;
};

const MessageGenericPreviewIcon = ({ name = 'attachment-file', size = 32, type = 'file', ...props }: MessageGenericPreviewIconProps) => (
	<Box
		flexDirection='column'
		justifyContent='center'
		alignItems='center'
		flexShrink={0}
		alignSelf='center'
		width='x48'
		height='x52'
		mis='x16'
		mbs='x12'
		mbe='x12'
		borderRadius='medium'
		bg='neutral'
	>
		<Icon {...props} name={name} size={size} />
		<Box fontScale='micro' color='default' numberOfLines={1} maxWidth='x40'>
			{type}
		</Box>
	</Box>
);

export default MessageGenericPreviewIcon;
