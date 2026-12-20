let enabled = false;

export const configureMatrixRTC = (settings: { enabled: boolean }): void => {
	enabled = settings.enabled;
};

/** Whether calls in federated rooms are allowed: off, this server neither announces nor reads memberships. */
export const isMatrixRTCEnabled = (): boolean => enabled;
