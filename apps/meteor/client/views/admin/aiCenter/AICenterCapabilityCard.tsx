import { Button, Card, CardBody, CardControls, CardHeader, CardTitle, FramedIcon } from '@rocket.chat/fuselage';
import type { ComponentProps, ReactElement, ReactNode } from 'react';
import { useId } from 'react';

import CapabilityStatus from './layout/CapabilityStatus';

export type AICenterCapabilityCardProps = {
	icon: ComponentProps<typeof FramedIcon>['icon'];
	title: string;
	description: string;
	status?: ReactNode;
	actionLabel: string;
	href: string;
};

const AICenterCapabilityCard = ({ icon, title, description, status, actionLabel, href }: AICenterCapabilityCardProps): ReactElement => {
	const titleId = useId();
	const descriptionId = useId();

	return (
		<Card role='region' aria-labelledby={titleId} aria-describedby={descriptionId}>
			<CardHeader>
				<FramedIcon icon={icon} />
				{status && <CapabilityStatus>{status}</CapabilityStatus>}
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
