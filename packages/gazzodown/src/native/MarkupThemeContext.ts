import { createContext, useContext } from 'react';

import { body, colors } from './theme';

export type MarkupColors = typeof colors;

export const MarkupThemeContext = createContext({ body, colors });

export const useMarkupColors = () => useContext(MarkupThemeContext);
