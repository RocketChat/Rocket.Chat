import { css } from '@rocket.chat/css-in-js';
import { Avatar, Box, Palette, Skeleton } from '@rocket.chat/fuselage';
import { useButtonPattern } from '@rocket.chat/fuselage-hooks';
import { FilePreviewIcon } from '@rocket.chat/ui-client';
import type { ReactNode, KeyboardEvent, MouseEvent, AllHTMLAttributes } from 'react';
import { useMemo } from 'react';

export type MessageComposerFileProps = {
	fileTitle: string;
	fileSubtitle: string;
	fileFormat: string;
	showPreview?: boolean;
	previewUrl?: string;
	alt?: string;
	actionIcon: ReactNode;
	error?: boolean;
	disabled?: boolean;
	onClick: () => void;
} & Omit<AllHTMLAttributes<HTMLButtonElement>, 'is'>;

const MessageComposerFile = ({
	fileTitle,
	fileSubtitle,
	fileFormat,
	showPreview,
	previewUrl,
	alt = '',
	actionIcon,
	error,
	disabled,
	onClick,
	className,
	...props
}: MessageComposerFileProps) => {
	// An enabled file is framed like a text field: its focus shows a ring
	const fieldStyle = css`
		min-width: 144px;
		vertical-align: baseline;
		word-break: break-all;
		outline: 0;
		color: ${Palette.text['font-default']};

		&:focus,
		&:focus-within {
			box-shadow: 0 0 0 2px ${Palette.shadow['shadow-highlight']};
		}
	`;

	const previewWrapperStyle = css`
		background-color: ${Palette.surface['surface-tint']};
		cursor: ${error || disabled ? 'not-allowed' : 'pointer'};

		&:hover {
			background-color: ${!error && !disabled ? Palette.surface['surface-hover'] : Palette.surface['surface-tint']};
		}
	`;

	const handleClick = (e: MouseEvent<Element> | KeyboardEvent<Element>) => {
		e.stopPropagation();
		if (!error && !disabled) {
			onClick();
		}
	};

	const buttonProps = useButtonPattern(handleClick);

	const subtitleColor = useMemo(() => {
		if (error) {
			return 'danger';
		}

		if (disabled) {
			return 'disabled';
		}

		return 'hint';
	}, [disabled, error]);

	return (
		<Box
			readOnly={error}
			className={[previewWrapperStyle, !error && !disabled && fieldStyle, className].filter(Boolean)}
			fontScale={!error && !disabled ? 'p2m' : undefined}
			role='group'
			aria-label={fileTitle}
			display='flex'
			flexShrink={0}
			flexGrow={0}
			padding={4}
			borderRadius='medium'
			borderWidth='default'
			borderColor={error ? 'error' : 'extra-light'}
			alignItems='center'
			position='relative'
			height='x58'
			width='x234'
			marginInlineEnd={8}
			onClick={handleClick}
			{...props}
		>
			{showPreview ? (
				<Box minWidth='x48'>
					{previewUrl ? (
						<Avatar objectFit='cover' url={previewUrl} size='x48' alt={alt} />
					) : (
						<Skeleton variant='rect' width='x48' height='x48' />
					)}
				</Box>
			) : (
				<FilePreviewIcon format={fileFormat} />
			)}
			<Box flexGrow={1} withTruncatedText marginInlineStart={4} display='flex' flexDirection='column'>
				<Box {...buttonProps} fontScale='p2' color={disabled ? 'disabled' : 'info'} withTruncatedText>
					{fileTitle}
				</Box>
				<Box fontScale='c1' color={subtitleColor} textTransform={!error ? 'uppercase' : 'none'} withTruncatedText>
					{fileSubtitle}
				</Box>
			</Box>
			{!disabled && <Box alignSelf='start'>{actionIcon}</Box>}
		</Box>
	);
};

export default MessageComposerFile;
