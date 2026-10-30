import { startRegistration } from '@simplewebauthn/browser';

type PasskeyCreationOptions = Parameters<typeof startRegistration>[0]['optionsJSON'];

/** Asks the browser to create a passkey for the options the server issued, and tells which browser created it. */
export const createPasskey = async (optionsJSON: PasskeyCreationOptions) => ({
	credential: await startRegistration({ optionsJSON }),
	userAgent: navigator.userAgent,
});
