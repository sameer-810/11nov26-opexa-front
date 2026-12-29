// A phone camera photo is 3 to 8 MB: slow on a site network, and over the server's limit for some uploads. In the
// browser it is made smaller before it is sent: the longest side at most 2048 px (a photo of an A4 bill stays easy to
// read), saved as JPEG. A small file, a PDF, or anything the browser cannot open is sent exactly as it was chosen.
// The phone apps send { uri, name, type } and are not changed.
const MAX_SIDE = 2048;
const SMALL_ENOUGH = 500 * 1024;

type Picked<F> = { name: string; file: F };

export async function shrinkPhoto<F>(picked: Picked<F>): Promise<Picked<F | Blob>> {
  const { name, file } = picked;
  if (typeof document === 'undefined' || typeof createImageBitmap === 'undefined' || !(file instanceof Blob)) return picked;
  if (file.size <= SMALL_ENOUGH || !/^image\/(jpeg|png|webp)$/.test(file.type)) return picked;
  try {
    const photo = await createImageBitmap(file); // turned the right way up, as the camera noted it
    const scale = Math.min(1, MAX_SIDE / Math.max(photo.width, photo.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(photo.width * scale);
    canvas.height = Math.round(photo.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return picked;
    ctx.fillStyle = '#fff'; // JPEG has no see-through parts
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
    photo.close();
    const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.8));
    if (!small || small.size >= file.size) return picked;
    const jpg = `${name.replace(/\.[^.]+$/, '')}.jpg`;
    return { name: jpg, file: new File([small], jpg, { type: 'image/jpeg' }) }; // a File: some uploads take the name from it
  } catch {
    return picked;
  }
}
