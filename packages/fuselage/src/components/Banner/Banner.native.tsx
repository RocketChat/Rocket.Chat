import { styled, Text, View } from '@tamagui/core';

import type { BannerContract } from './Banner.contract';

export type BannerProps = Pick<BannerContract, 'title' | 'children' | 'variant'>;

const BannerFrame = styled(View, {
	alignSelf: 'stretch',
	paddingVertical: 14,
	paddingHorizontal: 16,
	borderTopWidth: 4,
	borderBottomWidth: 1,
	borderBottomColor: '$rcx-stroke-extra-light',
	backgroundColor: '$rcx-surface-tint',

	variants: {
		variant: {
			neutral: { borderTopColor: 'transparent' },
			info: { borderTopColor: '$rcx-status-font-on-info' },
			success: { borderTopColor: '$rcx-status-font-on-success' },
			warning: { borderTopColor: '$rcx-status-font-on-warning' },
			danger: { borderTopColor: '$rcx-status-font-on-danger' },
		},
	} as const,
});

const BannerTitle = styled(Text, {
	fontSize: 14,
	lineHeight: 20,
	fontWeight: '700',
	color: '$rcx-font-default',
});

const BannerBody = styled(Text, {
	fontSize: 14,
	lineHeight: 20,
	color: '$rcx-font-default',

	variants: {
		spaced: {
			true: { marginTop: 4 },
		},
	} as const,
});

const Banner = ({ title, children, variant = 'neutral' }: BannerProps) => (
	<BannerFrame variant={variant}>
		{title ? <BannerTitle>{title}</BannerTitle> : null}
		{children ? <BannerBody spaced={Boolean(title)}>{children}</BannerBody> : null}
	</BannerFrame>
);

export default Banner;
