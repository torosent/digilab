import { heicTo, isHeic } from 'heic-to/csp';
import { createCanvas, filters, hasEdits, renderLook } from './filters';

export const accepted = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif';

export async function decodePhoto(file) {
  if (file.size > 25_000_000) throw new Error('Choose a file no larger than 25 MB.');
  const heic = await isHeic(file);
  if (!heic && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPEG, PNG, WebP or HEIC photo.');
  }

  let image;
  try {
    image = await createImageBitmap(file);
  } catch (error) {
    if (!heic) throw new Error('Could not open this photo. Try another file.', { cause: error });
    try {
      image = await heicTo({ blob: file, type: 'bitmap' });
    } catch (decodeError) {
      throw new Error('Could not decode this HEIC photo. Try exporting a PNG from Photos.', { cause: decodeError });
    }
  }
  const { width, height } = image;
  if (!width || !height || width * height > 25_000_000) {
    image.close();
    throw new Error('Choose a photo up to 25 megapixels. Larger photos are not resized.');
  }
  return { image, format: heic ? 'HEIC' : file.type.split('/')[1].toUpperCase() };
}

export async function openPhoto(file) {
  const { image, format } = await decodePhoto(file);
  const { width, height } = image;
  const scale = Math.min(1, 1600 / Math.max(width, height));
  const preview = createCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
  preview.getContext('2d').drawImage(image, 0, 0, preview.width, preview.height);
  const thumb = createCanvas(300, 200);
  const fit = Math.max(thumb.width / width, thumb.height / height);
  thumb.getContext('2d').drawImage(preview, (300 - width * fit) / 2, (200 - height * fit) / 2, width * fit, height * fit);
  return { file, image, preview, thumb, format };
}

export async function exportPhoto({ file, image }, index, amount, lut, effects, stamp) {
  if (!hasEdits(index, amount, effects, stamp)) return file;
  const canvas = createCanvas(image.width, image.height);
  try {
    renderLook(image, canvas, index, amount, lut, effects, stamp);
    const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (png?.type !== 'image/png') throw new Error('Full-resolution PNG encoding failed.');
    const stem = file.name.replace(/\.[^.]+$/, '');
    const suffix = !index ? '-edited' : lut ? '-corrected' : '';
    return new File([png], `${stem}-${filters[index][0].replaceAll(' ', '-')}${suffix}.png`, { type: png.type });
  } finally {
    canvas.width = 0;
  }
}

export function download(file) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(file);
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
