# Captioned visitor uploads with a message receipt

An Omnichannel App can use the upload creator to send a file and caption as one visitor message in an existing open room. The App needs `upload.write` and `message.read`. The visitor token must belong to that room. Do not supply an agent user or a thread ID.

```ts
const creator = modify.getCreator().getUploadCreator();
if (!creator.uploadVisitorBuffer) {
    throw new Error('Visitor upload receipts unavailable');
}
const { uploadId, messageId } = await creator.uploadVisitorBuffer(bytes, {
    filename: 'photo.png', room, visitorToken, caption: 'Package label',
});
```

Pass an empty string for no caption. The result identifies the stored file and the distinct visitor message. The host checks the persisted room, visitor, caption and file association before returning a receipt. It does not confirm delivery to a client device.

Storage, sending and readback are separate operations. If the call fails, a file or message may already exist. Reconcile before retrying; do not send a second caption or automatically fall back to `uploadBuffer`. The existing upload API is unchanged.
