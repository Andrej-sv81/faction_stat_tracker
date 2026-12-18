const maxUploadBytes = 5 * 1024 * 1024;
const maxStoredImageBytes = 160_000;
const supportedImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

export function validateFactionImageFile(file: Pick<File, 'size' | 'type'>): void {
  if (!supportedImageTypes.has(file.type)) {
    throw new Error('Choose a JPG, PNG, WebP, or GIF image.');
  }
  if (file.size > maxUploadBytes) {
    throw new Error('Choose an image smaller than 5 MB.');
  }
}

export async function encodeFactionImage(file: File): Promise<Blob> {
  validateFactionImageFile(file);
  const image = await createImageBitmap(file);

  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image processing is unavailable in this browser.');

    for (const maxDimension of [512, 384, 256]) {
      const scale = Math.min(1, maxDimension / image.width, maxDimension / image.height);
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      for (const quality of [0.82, 0.68, 0.54]) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/webp', quality),
        );
        if (!blob || blob.type !== 'image/webp') {
          throw new Error('This browser could not compress the image. Try a different browser.');
        }
        if (blob.size <= maxStoredImageBytes) return blob;
      }
    }

    throw new Error('This image is too detailed to store. Choose a smaller image.');
  } finally {
    image.close();
  }
}
