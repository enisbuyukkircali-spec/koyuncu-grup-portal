import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

export const size = { width: 40, height: 40 };
export const contentType = 'image/png';
export const dynamic = 'force-static';

export default async function Icon() {
  const logo = await readFile(join(process.cwd(), 'public/brand/koyuncu-grup.png'));
  // The K is centred at (20, 22) in the original 130 × 46 logo.
  return new ImageResponse(
    <div style={{ ...size, display: 'flex', overflow: 'hidden', borderRadius: 7 }}>
      <img alt="" src={`data:image/png;base64,${logo.toString('base64')}`}
        width={130} height={46} style={{ position: 'absolute', left: 0, top: -2 }} />
    </div>,
    size,
  );
}
