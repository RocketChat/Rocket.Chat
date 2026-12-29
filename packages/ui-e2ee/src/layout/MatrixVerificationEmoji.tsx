import { css } from '@rocket.chat/css-in-js';
import { Box, Stack, Text } from '@rocket.chat/fuselage';

const codes = css`
	display: grid;
	grid-template-columns: repeat(8, minmax(0, 1fr));
	row-gap: 1rem;
	list-style: none;
	margin: 0;
	padding: 0;
	text-align: center;
	overflow-wrap: anywhere;

	& > li {
		grid-column: span 2;
		min-width: 0;
	}

	& > li:nth-child(5) {
		grid-column: 2 / span 2;
	}
`;

type MatrixVerificationEmojiProps = {
	emoji: string[];
	descriptions: string[];
};

const MatrixVerificationEmoji = ({ emoji, descriptions }: MatrixVerificationEmojiProps) => (
	<Box is='ol' className={codes} dir='ltr' lang='en' data-testid='matrix-verify-emoji'>
		{emoji.map((symbol, index) => (
			<Stack is='li' key={`${index}:${symbol}`} gap='x4' align='center'>
				<Text is='span' fontScale='h1' aria-hidden='true'>
					{symbol}
				</Text>
				<Text is='span' fontScale='p2'>{`${index + 1}. ${descriptions[index]}`}</Text>
			</Stack>
		))}
	</Box>
);

export default MatrixVerificationEmoji;
