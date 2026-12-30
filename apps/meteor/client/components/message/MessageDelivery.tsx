import { Button, ButtonGroup, Stack, Text } from '@rocket.chat/fuselage';
import type { TranslationKey } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

export type MessageDeliveryState = {
	status: 'sending' | 'failed' | 'review';
	notice?: TranslationKey;
	details?: readonly string[];
	actions: { label: TranslationKey; primary?: boolean; onClick: () => void }[];
};

export type MessageDeliveryProps = {
	delivery: MessageDeliveryState;
};

const roles = { sending: 'status', failed: 'alert', review: undefined } as const;
const colors = { sending: 'secondary-info', failed: 'danger', review: undefined } as const;

/** What is happening to a message that has not been sent, and what can be done about it. */
const MessageDelivery = ({ delivery: { status, notice, details, actions } }: MessageDeliveryProps) => {
	const { t } = useTranslation();

	if (!notice) return null;

	return (
		<Stack gap='x8'>
			<Text role={roles[status]} fontScale='c1' color={colors[status]}>
				{t(notice)}
			</Text>
			{!!details?.length && (
				<Stack direction='row' wrap gap='x8'>
					{details.map((detail) => (
						<Text key={detail} breakWords>
							<bdi>{detail}</bdi>
						</Text>
					))}
				</Stack>
			)}
			<ButtonGroup>
				{actions.map(({ label, primary, onClick }) => (
					<Button key={label} size='small' variant={primary ? 'primary' : undefined} onClick={onClick}>
						{t(label)}
					</Button>
				))}
			</ButtonGroup>
		</Stack>
	);
};

export default MessageDelivery;
