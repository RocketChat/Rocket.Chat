import { Button, ButtonGroup, Callout, Stack, Text } from '@rocket.chat/fuselage';

export type EncryptionNoticeAction = {
	id?: string;
	label: string;
	disabled?: boolean;
	onPress: () => void;
};

export type EncryptionNotice = {
	id?: string;
	type: 'text' | 'success-text' | 'info' | 'success' | 'warning' | 'danger';
	/** Each string is its own paragraph. */
	text: string | string[];
	announce?: boolean;
	actions?: EncryptionNoticeAction[];
};

export type EncryptionNoticeItemProps = { notice: EncryptionNotice };

const EncryptionNoticeItem = ({ notice }: EncryptionNoticeItemProps) => {
	const { id, type, text, announce, actions } = notice;
	const role = announce ? 'status' : undefined;
	if (type === 'text' || type === 'success-text') {
		const success = type === 'success-text';
		return (
			<Text data-testid={id} role={role} fontScale={success ? 'c1' : undefined} color={success ? 'status-font-on-success' : undefined}>
				{text}
			</Text>
		);
	}

	return (
		<Callout
			type={type}
			role={role}
			data-testid={id}
			actions={
				actions?.length ? (
					<ButtonGroup wrap>
						{actions.map(({ id, label, disabled, onPress }) => (
							<Button key={label} data-testid={id} disabled={disabled} onPress={onPress}>
								{label}
							</Button>
						))}
					</ButtonGroup>
				) : undefined
			}
		>
			{typeof text === 'string' ? (
				text
			) : (
				<Stack gap='x4'>
					{text.map((paragraph) => (
						<Text key={paragraph}>{paragraph}</Text>
					))}
				</Stack>
			)}
		</Callout>
	);
};

export default EncryptionNoticeItem;
