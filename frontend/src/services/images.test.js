import { afterEach, expect, test, vi } from 'vitest';
import { imageUploadData } from './images';
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
test('Small photos retain their original contents', async () => {
  const file = new File(['small-photo'], 'car.png', { type: 'image/png' });
  expect(await imageUploadData(file)).toBe('data:image/png;base64,c21hbGwtcGhvdG8=');
});
test('Large photos are resized beneath the hosted request limit', async () => {
  vi.stubGlobal(
    'FileReader',
    class {
      readAsDataURL() {
        this.result = 'data:image/png;base64,' + 'A'.repeat(4 * 1024 * 1024);
        queueMicrotask(() => this.onload());
      }
    },
  );
  vi.stubGlobal(
    'Image',
    class {
      naturalWidth = 4096;
      naturalHeight = 3072;
      set src(_value) {
        queueMicrotask(() => this.onload());
      }
    },
  );
  const drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    fillRect: vi.fn(),
    drawImage,
  });
  const encode = vi
    .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
    .mockReturnValue('data:image/jpeg;base64,b3B0aW1pemVk');
  expect(await imageUploadData({})).toBe('data:image/jpeg;base64,b3B0aW1pemVk');
  expect(drawImage.mock.calls[0].slice(1)).toEqual([0, 0, 2048, 1536]);
  expect(encode).toHaveBeenCalledWith('image/jpeg', 0.9);
});
test('Unreadable photos give a clear error before an upload is attempted', async () => {
  vi.stubGlobal(
    'FileReader',
    class {
      readAsDataURL() {
        queueMicrotask(() => this.onerror());
      }
    },
  );
  await expect(imageUploadData({})).rejects.toThrow('Unable to read this photo.');
});
