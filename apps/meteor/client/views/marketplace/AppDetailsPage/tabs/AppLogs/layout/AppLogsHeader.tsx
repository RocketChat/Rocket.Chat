import { Stack } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type AppLogsHeaderProps = { children: ReactNode };

/**
 * The controls above an app's log list, stacked.
 */
export const AppLogsHeader = ({ children }: AppLogsHeaderProps) => <Stack gap='x16'>{children}</Stack>;
