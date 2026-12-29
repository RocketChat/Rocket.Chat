/**
 * Whether `PORT` names a Windows named pipe instead of a TCP port. Kept to match Meteor's webapp.
 */
export const isWindowsNamedPipe = (port: string): boolean => /\\\\?.+\\pipe\\?.+/.test(port);
