import type { ReactNode } from 'react';

import type { CommonAttributes, PressEvents } from '../../types/Attributes.contract.js';
import type { AvatarAccessibilityAttributes } from './AvatarContainer.contract.js';

export type AvatarStackContract = CommonAttributes &
	AvatarAccessibilityAttributes &
	PressEvents & {
		children?: ReactNode;
	};
