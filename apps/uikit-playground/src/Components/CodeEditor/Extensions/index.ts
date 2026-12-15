import { javascript } from '@codemirror/lang-javascript';

import basicSetup from './basicSetup';
import highlightStyle from './HighlightStyle';
import theme from './theme';

const extensions = [highlightStyle, javascript(), basicSetup, ...theme];

export default extensions;
