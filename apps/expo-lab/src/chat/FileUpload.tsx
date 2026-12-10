import { useState } from 'react';

import { useSDK } from './sdk';

type Asset = { uri: string; fileName?: string | null; mimeType?: string | null };

export function useFileUpload(rid: string) {
	const { serverUrl, uid, token } = useSDK();
	const [uploading, setUploading] = useState(false);

	const upload = async (asset: Asset) => {
		const name = asset.fileName ?? asset.uri.split('/').pop() ?? 'upload';
		const form = new FormData();
		form.append('file', { uri: asset.uri, name, type: asset.mimeType ?? 'application/octet-stream' } as unknown as Blob);
		form.append('description', '');
		const response = await fetch(`${serverUrl}/api/v1/rooms.upload/${rid}`, {
			method: 'POST',
			headers: { 'X-User-Id': uid, 'X-Auth-Token': token },
			body: form,
		});
		if (!response.ok) throw new Error(`Upload failed (${response.status})`);
	};

	const pickImage = async () => {
		const ImagePicker = await import('expo-image-picker');
		const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
		const asset = result.assets?.[0];
		if (result.canceled || !asset) return;
		setUploading(true);
		try {
			await upload(asset);
		} finally {
			setUploading(false);
		}
	};

	return { pickImage, uploading };
}
