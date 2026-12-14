export const formatIntegrationChannels = (channel?: string | string[]): string => {
	if (typeof channel === 'string') {
		return channel;
	}

	return Array.isArray(channel) ? channel.join(', ') : '';
};
