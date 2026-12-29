import { css } from '@rocket.chat/css-in-js';
import { Box, Palette } from '@rocket.chat/fuselage';
import { memo } from 'react';

import MarkdownText from '../../../../components/MarkdownText';

const textAreaFrame = css`
	position: relative;
	align-items: flex-start;
	flex-grow: 1;
	min-width: 144px;
	vertical-align: baseline;
	outline: 0;
	cursor: default;
	border: 1px solid ${Palette.stroke['stroke-light']};
	border-radius: 4px;
	background-color: ${Palette.surface['surface-light']};
	color: ${Palette.text['font-default']};

	&:hover {
		border-color: ${Palette.stroke['stroke-dark']};
	}

	&:focus,
	&:focus-within {
		border-color: ${Palette.stroke['stroke-highlight']};
		box-shadow: 0 0 0 2px ${Palette.shadow['shadow-highlight']};
	}

	&:active {
		border-color: ${Palette.stroke['stroke-dark']};
		box-shadow: none;
	}
`;

export type CannedResponsesComposerPreviewProps = { text: string };

/**
 * The canned response's message rendered as Markdown, framed like the text area it replaces.
 */
const CannedResponsesComposerPreview = ({ text }: CannedResponsesComposerPreviewProps) => {
	const textM = text.split(/\n/).join('  \n');

	return (
		<Box
			className={textAreaFrame}
			style={{ wordBreak: 'normal' }}
			display='flex'
			flexDirection='column'
			paddingBlock='none'
			paddingInline='x12'
			fontScale='p2m'
			rcx-box--animated
		>
			<MarkdownText width='full' flexGrow={1} content={textM} parseEmoji={true} />
		</Box>
	);
};

export default memo(CannedResponsesComposerPreview);
