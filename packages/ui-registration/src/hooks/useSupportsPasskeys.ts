/** Whether this browser can sign in with a passkey. */
export const useSupportsPasskeys = (): boolean => typeof window.PublicKeyCredential === 'function';
