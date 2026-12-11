import type { AvatarProps } from '@rocket.chat/fuselage';
import { Avatar, Skeleton } from '@rocket.chat/fuselage';
import { useStableCallback, usePrevious } from '@rocket.chat/fuselage-hooks';
import type { SyntheticEvent } from 'react';
import { useState } from 'react';

export type BaseAvatarProps = Omit<AvatarProps, 'is'>;

const BaseAvatar = ({ url, onLoad, onError, size, ...props }: BaseAvatarProps) => {
	const [unloaded, setUnloaded] = useState(false);
	const prevUrl = usePrevious(url);

	const handleLoad = useStableCallback((event: SyntheticEvent<HTMLImageElement, Event>) => {
		setUnloaded(false);
		onLoad?.(event);
	});

	const handleError = useStableCallback((event: SyntheticEvent<HTMLImageElement, ErrorEvent>) => {
		setUnloaded(true);
		onError?.(event);
	});

	if (unloaded && url === prevUrl) {
		const { className, id, title, testID } = props;
		const ariaAndData = Object.fromEntries(Object.entries(props).filter(([key]) => key.startsWith('aria-') || key.startsWith('data-')));
		return (
			<Skeleton
				{...ariaAndData}
				aria-hidden='true'
				variant='rect'
				width={size}
				height={size}
				className={className}
				id={id}
				title={title}
				testID={testID}
			/>
		);
	}

	return <Avatar aria-hidden='true' onLoad={handleLoad} onError={handleError} url={url} size={size} {...props} />;
};

export default BaseAvatar;
