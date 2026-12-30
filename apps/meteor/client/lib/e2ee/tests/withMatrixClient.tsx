import type { ReactNode } from 'react';

import MatrixClientProvider from '../../../providers/MatrixClientProvider';

/** Wrapper for `mockAppRoot().wrap()`: the screens get the engine as the application injects it. */
export const withMatrixClient = (children: ReactNode) => <MatrixClientProvider>{children}</MatrixClientProvider>;
