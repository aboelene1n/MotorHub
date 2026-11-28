import api from './api';
export function imageUrl(src) {
  if (!src) return '/vehicle-placeholder.svg';
  return src.startsWith('/uploads/')
    ? new URL(api.defaults.baseURL, window.location.origin).origin + src
    : src;
}

export async function imageUploadData(file) {
  const original = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Unable to read this photo.'));
    reader.readAsDataURL(file);
  });
  // Leave room for JSON and headers beneath the hosting request-body limit.
  const limit = 4 * 1024 * 1024;
  if (original.length < limit) return original;
  const image = await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to read this photo.'));
    img.src = original;
  });
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 2048 / Math.max(image.naturalWidth, image.naturalHeight));
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Photo processing is unavailable in this browser.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.9, 0.8, 0.7, 0.6]) {
    const result = canvas.toDataURL('image/jpeg', quality);
    if (result.length < limit) return result;
  }
  throw new Error('Choose a smaller photo.');
}
