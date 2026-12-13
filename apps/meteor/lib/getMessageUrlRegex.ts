// Only include a path apostrophe when more path text follows, so a closing quote stays outside the URL.
export const getMessageUrlRegex = (): RegExp =>
	/([A-Za-z]{3,9}):\/\/([-;:&=+$,\w]+@{1})?([-A-Za-z0-9.]+)+:?(\d+)?((\/(?:[-+=!:~%/.@,\w]|'(?=[\w%-]))*)?\??([-+=&!:;%@/.,\w]+)?(?:#([^\s)]+))?)?/g;
