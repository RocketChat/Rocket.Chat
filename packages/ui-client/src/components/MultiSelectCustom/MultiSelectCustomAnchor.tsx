import { css } from '@rocket.chat/css-in-js';
import { Box, Icon, Palette } from '@rocket.chat/fuselage';
import type { TranslationKey } from '@rocket.chat/ui-contexts';
import type { ComponentPropsWithoutRef } from 'react';
import { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';

export type MultiSelectCustomAnchorProps = {
	collapsed: boolean;
	defaultTitle: string;
	selectedOptionsTitle: string;
	selectedOptionsCount: number;
	maxCount: number;
} & ComponentPropsWithoutRef<typeof Box>;

const MultiSelectCustomAnchor = forwardRef<HTMLElement, MultiSelectCustomAnchorProps>(function MultiSelectCustomAnchor(
	{ className, collapsed, selectedOptionsCount, selectedOptionsTitle, defaultTitle, maxCount, ...props },
	ref,
) {
	const { t } = useTranslation();
	// The anchor looks like the field of a select
	const customStyle = css`
		position: relative;
		min-width: 144px;
		padding: 8px 15px;
		vertical-align: baseline;
		word-break: break-all;
		outline: 0;
		cursor: default;
		border: 1px solid ${Palette.stroke['stroke-light']};
		border-radius: 4px;
		background-color: ${Palette.surface['surface-light']};
		color: ${Palette.text['font-default']};

		&:hover {
			border-color: ${Palette.stroke['stroke-dark']};
			cursor: pointer;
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
	const isDirty = selectedOptionsCount > 0 && selectedOptionsCount !== maxCount - 1;

	return (
		<Box
			ref={ref}
			role='button'
			tabIndex={0}
			display='flex'
			flexGrow={1}
			justifyContent='space-between'
			alignItems='center'
			height='x40'
			fontScale='p2m'
			className={[customStyle, ...(Array.isArray(className) ? className : [className])].filter(Boolean)}
			{...props}
		>
			{isDirty ? `${t(selectedOptionsTitle as TranslationKey)} (${selectedOptionsCount})` : t(defaultTitle as TranslationKey)}
			<Icon name={collapsed ? 'chevron-up' : 'chevron-down'} size='x20' color='hint' />
		</Box>
	);
});

export default MultiSelectCustomAnchor;
