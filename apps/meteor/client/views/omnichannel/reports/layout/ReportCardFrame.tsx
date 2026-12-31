import { Box, Card, CardBody, CardCol, CardRow, CardTitle, Text } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';
import { forwardRef } from 'react';

type ReportCardFrameProps = {
	id: string;
	title: string;
	subtitle?: string;
	/** The controls on the end of the header row, such as the period selector and the download button. */
	actions: ReactNode;
	isPending?: boolean;
	children: ReactNode;
};

/**
 * A report's card filling its grid cell: the title and actions in a row, then the content centred in the rest.
 */
const ReportCardFrame = forwardRef<HTMLElement, ReportCardFrameProps>(function ReportCardFrame(
	{ id, title, subtitle, actions, isPending, children },
	ref,
) {
	return (
		<Box height='full' display='grid' ref={ref}>
			<Card aria-busy={isPending} data-qa={id}>
				<Box display='flex' alignItems='center' justifyContent='space-between' gap='x8'>
					<CardCol>
						<CardTitle>{title}</CardTitle>
						<Text is='span' color='hint' fontScale='c1' data-qa='report-summary'>
							{subtitle}
						</Text>
					</CardCol>
					<CardCol>
						<CardRow>{actions}</CardRow>
					</CardCol>
				</Box>
				<CardBody flexDirection='column' height='full'>
					<Box height='full' display='flex' flexDirection='column' justifyContent='center'>
						{children}
					</Box>
				</CardBody>
			</Card>
		</Box>
	);
});

export default ReportCardFrame;
