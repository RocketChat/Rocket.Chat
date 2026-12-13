// Keep punctuation inside paths without consuming a closing quote or an unmatched parenthesis around the link.
export const getMessageUrlRegex = (): RegExp =>
	/([A-Za-z]{3,9}):\/\/([-;:&=+$,\w]+@{1})?([-A-Za-z0-9.]+)+:?(\d+)?((\/(?:[-+=!:~%/.@,\w]|'+(?=[\w%/-])|\([-+=!:~%/.@,'\w]*\))*)?\??([-+=&!:;%@/.,\w]+)?(?:#([^\s)]+))?)?/g;
