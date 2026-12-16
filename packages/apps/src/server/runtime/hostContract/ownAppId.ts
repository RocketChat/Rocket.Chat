/** Make the app id that an argument carries, when it carries one, name the app of the connection. */
export const withOwnAppId = <T extends object>(value: T, appId: string): T => ('appId' in value ? { ...value, appId } : value);
