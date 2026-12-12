import { browserSupportsWebAuthn } from '@simplewebauthn/browser';
import { useMemo } from 'react';

/** Whether this browser can create passkeys and sign in with them. */
export const useSupportsPasskeys = (): boolean => useMemo(() => browserSupportsWebAuthn(), []);
