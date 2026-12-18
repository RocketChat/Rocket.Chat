export const isRelativeURL = (str: string): boolean => str !== '/' && !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(str);
