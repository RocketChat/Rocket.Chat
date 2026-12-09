import type { IMessage } from '@rocket.chat/core-typings';
import { Stack } from '@rocket.chat/fuselage';
import { GenericNoResults } from '@rocket.chat/ui-client';
import { memo } from 'react';

import AuditMessageList from './AuditMessageList';

export type AuditResultProps = {
	className?: string;
	messages: IMessage[];
};

const AuditResult = ({ className, messages }: AuditResultProps) => {
	if (messages.length === 0) {
		return <GenericNoResults />;
	}

	return (
		<Stack className={className} role='list' aria-live='polite'>
			<AuditMessageList messages={messages} />
		</Stack>
	);
};

export default memo(AuditResult);
