import { styled, Text, View } from '@tamagui/core';

import type { CalloutContract } from './Callout.contract';
import { Icon } from '../Icon';

export type CalloutProps = Pick<CalloutContract, 'type' | 'title' | 'icon' | 'children'>;

const defaultIcons = {
	info: 'info-circled',
	success: 'checkmark-circled',
	warning: 'warning',
	danger: 'ban',
} as const;

const CalloutFrame = styled(View, {
	flexDirection: 'row',
	padding: 12,
	borderWidth: 1,
	borderRadius: 4,
	borderColor: '$rcx-font-secondary-info',
	backgroundColor: '$rcx-surface-light',

	variants: {
		type: {
			info: { borderColor: '$rcx-status-font-on-info' },
			success: { borderColor: '$rcx-status-font-on-success' },
			warning: { borderColor: '$rcx-status-font-on-warning' },
			danger: { borderColor: '$rcx-status-font-on-danger' },
		},
	} as const,
});

const CalloutBody = styled(View, {
	flex: 1,
	marginLeft: 12,
});

const CalloutTitle = styled(Text, {
	fontSize: 14,
	lineHeight: 20,
	fontWeight: '700',
	color: '$rcx-font-default',
});

const CalloutContent = styled(Text, {
	fontSize: 14,
	lineHeight: 20,
	color: '$rcx-font-default',

	variants: {
		spaced: {
			true: { marginTop: 4 },
		},
	} as const,
});

const Callout = ({ type, title, icon, children }: CalloutProps) => (
	<CalloutFrame type={type}>
		<Icon name={icon ?? (type ? defaultIcons[type] : 'info-circled')} size='x20' color={type ? `status-font-on-${type}` : undefined} />
		<CalloutBody>
			{title ? <CalloutTitle>{title}</CalloutTitle> : null}
			{children ? <CalloutContent spaced={Boolean(title)}>{children}</CalloutContent> : null}
		</CalloutBody>
	</CalloutFrame>
);

export default Callout;
