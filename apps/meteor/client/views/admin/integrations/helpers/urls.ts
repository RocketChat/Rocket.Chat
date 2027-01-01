export function urlsToArray(urls: string): string[] {
	return urls.split('\n').filter((url) => url.trim() !== '');
}
