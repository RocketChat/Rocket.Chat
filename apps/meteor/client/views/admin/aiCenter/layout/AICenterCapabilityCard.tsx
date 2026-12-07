import { Box, Button, Card, CardBody, CardControls, CardHeader, CardTitle, FramedIcon } from '@rocket.chat/fuselage';
import type { ComponentProps, ReactElement, ReactNode } from 'react';
import { useId } from 'react';

export type AICenterCapabilityCardProps = {
	icon: ComponentProps<typeof FramedIcon>['icon'];
	title: string;
	description: string;
	status?: ReactNode;
	actionLabel: string;
	href: string;
};

/**
 * An AI capability: its icon with its status at the far end, its name, what it does, and the link to configure it.
 */
const AICenterCapabilityCard = ({ icon, title, description, status, actionLabel, href }: AICenterCapabilityCardProps): ReactElement => {
	const titleId = useId();
	const descriptionId = useId();

	return (
		<Card role='region' aria-labelledby={titleId} aria-describedby={descriptionId}>
			<CardHeader>
				<FramedIcon icon={icon} />
				{status && <Box marginInlineStart='auto'>{status}</Box>}
			</CardHeader>
			<CardTitle id={titleId}>{title}</CardTitle>
			<CardBody id={descriptionId} flexDirection='column'>
				{description}
			</CardBody>
			<CardControls>
				<Button is='a' href={href} size='medium'>
					{actionLabel}
				</Button>
			</CardControls>
		</Card>
	);
};

export default AICenterCapabilityCard;
