import { getRootUrl } from '../rootUrl';

export const addServerUrlToIndex = (file: string): string => {
	const rootUrl = getRootUrl()?.replace(/\/$/, '');
	return file.replace('<body>', `<body><script> SERVER_URL = '${rootUrl}'; </script>`);
};
