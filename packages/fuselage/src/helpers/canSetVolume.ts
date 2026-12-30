/** iOS leaves the volume to the hardware buttons: a media element there ignores the one it is given. */
export const canSetVolume = (ownerDocument: Document) => {
	const probe = ownerDocument.createElement('video');
	probe.volume = 0.5;
	return probe.volume === 0.5;
};
