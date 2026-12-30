/** Tells whether a file is already in this browser's memory, so its URL is not a path of the server. */
export const isLocalFileUrl = (url: string): boolean => url.startsWith('blob:');
