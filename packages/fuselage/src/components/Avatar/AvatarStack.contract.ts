import type { ReactNode } from 'react';

import type { CommonAttributes, PressEvents } from '../../types/Attributes.contract';
import type { AvatarAccessibilityAttributes } from './AvatarContainer.contract';

export type AvatarStackContract = CommonAttributes &
	AvatarAccessibilityAttributes &
	PressEvents & {
		children?: ReactNode;
	};
