type WebKitVideoElement = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

/** Safari on iPhone takes only a video to full screen, with its own controls, and not the element around it. */
export const canVideoFullScreen = (ownerDocument: Document) => 'webkitEnterFullscreen' in ownerDocument.createElement('video');

export const enterVideoFullScreen = (video: WebKitVideoElement | null) => {
	video?.webkitEnterFullscreen?.();
};
