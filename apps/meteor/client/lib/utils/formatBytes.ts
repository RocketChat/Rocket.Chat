export const formatBytes = (bytes: number, decimals?: number): string => {
	if (bytes === 0) {
		return '0 Bytes';
	}

	const k = 1024;
	const dm = decimals || 0;

	const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB'];

	let i = Math.floor(Math.log(bytes) / Math.log(k));
	if (i < sizes.length - 1 && Number((bytes / Math.pow(k, i)).toFixed(dm)) >= k) {
		i++;
	}

	return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
};
