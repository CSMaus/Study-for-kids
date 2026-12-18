import jsQR from "jsqr";
import qrcode from "qrcode-generator";

/**
 * the drawing and the reading of a QR code, on the device and with no request: the drawing is by qrcode-generator (MIT),
 * the reading of a picture by jsQR (Apache-2.0)
 */

/** the quiet border of a code, in modules, which the standard asks for so that a reader finds the edge */
export const QUIET = 4;

/** the modules of a code for a text, row by row: true is a dark one */
export function qrMatrix(text: string): boolean[][] {
  const code = qrcode(0, "L");
  code.addData(text, "Byte");
  code.make();
  const size = code.getModuleCount();
  return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, col) => code.isDark(row, col)));
}

/** the outline of the dark modules as one path, a run of a row at a time, in the units of a module and with the quiet border around */
export function qrPath(matrix: readonly (readonly boolean[])[]): string {
  const parts: string[] = [];
  matrix.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (!row[x]) {
        x++;
        continue;
      }
      const from = x;
      while (x < row.length && row[x]) x++;
      parts.push(`M${from + QUIET} ${y + QUIET}h${x - from}v1h${-(x - from)}z`);
    }
  });
  return parts.join("");
}

/** the width of a code with its border, in modules */
export const qrSpan = (matrix: readonly (readonly boolean[])[]): number => matrix.length + 2 * QUIET;

/** the text of a code in a picture (the pixels as red, green, blue, alpha in a row), or null when there is none or it cannot be read */
export function readQr(data: Uint8ClampedArray, width: number, height: number): string | null {
  try {
    return jsQR(data, width, height)?.data ?? null;
  } catch {
    return null;
  }
}

/** a picture file read for the code in it; null when the file is no picture, the browser cannot draw it, or it holds no code */
export async function scanImage(file: Blob): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
    return readQr(data, width, height);
  } catch {
    return null;
  }
}
