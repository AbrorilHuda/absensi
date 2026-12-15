import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function exportBase64File(params: {
  filename: string;
  base64: string;
  mimeType: string;
  title: string;
}): Promise<void> {
  const { filename, base64, mimeType, title } = params;

  if (Capacitor.isNativePlatform()) {
    await Filesystem.writeFile({
      path: filename,
      data: base64,
      directory: Directory.Cache,
    });
    const { uri } = await Filesystem.getUri({
      path: filename,
      directory: Directory.Cache,
    });
    await Share.share({
      title,
      text: title,
      url: uri,
      dialogTitle: `Simpan / Bagikan ${filename}`,
    });
    return;
  }

  const blob = base64ToBlob(base64, mimeType);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportBinaryFile(params: {
  filename: string;
  data: Uint8Array | ArrayBuffer;
  mimeType: string;
  title: string;
}): Promise<void> {
  const bytes =
    params.data instanceof Uint8Array ? params.data : new Uint8Array(params.data);
  await exportBase64File({
    filename: params.filename,
    base64: uint8ToBase64(bytes),
    mimeType: params.mimeType,
    title: params.title,
  });
}

export async function exportTextFile(params: {
  filename: string;
  content: string;
  mimeType: string;
  title: string;
}): Promise<void> {
  const bytes = new TextEncoder().encode(params.content);
  await exportBinaryFile({
    filename: params.filename,
    data: bytes,
    mimeType: params.mimeType,
    title: params.title,
  });
}
