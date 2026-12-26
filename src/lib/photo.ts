const SIDE = 256; // pixels. Sharp at every size the app shows, and small enough to keep in the browser.

/** Reads a picture and stores the middle of it as a small square JPG. Throws a message a teacher can act on. */
export async function readPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    const side = Math.min(width, height);
    if (!side) throw new Error("no size");
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIDE;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#fff"; // behind a see-through picture
    context.fillRect(0, 0, SIDE, SIDE);
    context.imageSmoothingQuality = "high";
    // In a tall photo the face is above the middle.
    context.drawImage(image, (width - side) / 2, (height - side) * 0.3, side, side, 0, 0, SIDE, SIDE);
    return canvas.toDataURL("image/jpeg", 0.85);
  } catch {
    throw new Error(`“${file.name}” could not be opened. Use a JPG, PNG or WebP picture.`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const isPhoto = (v: unknown) => v === undefined || (typeof v === "string" && /^data:image\/jpeg;base64,[\w+/=]+$/.test(v));

/** "Dela Cruz, Maria Santos" is MD: the first name, then the last name. */
export function initials(name: string) {
  const [last = "", first = ""] = name.split(",").map((part) => part.trim());
  const letters = first ? [first, last] : last.split(/\s+/).slice(0, 2);
  return letters.map((word) => [...word][0] ?? "").join("").toUpperCase();
}
