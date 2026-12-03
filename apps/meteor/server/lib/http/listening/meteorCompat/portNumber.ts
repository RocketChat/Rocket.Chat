/**
 * Reads `PORT` as any JavaScript number (hexadecimal, exponent, surrounding spaces, fractions that Node then rejects),
 * `NaN` when it is not one. Kept to match Meteor's webapp.
 */
export const portNumber = (port: string): number => Number(port);
