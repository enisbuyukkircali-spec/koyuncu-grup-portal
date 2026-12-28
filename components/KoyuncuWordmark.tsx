import Image from 'next/image';
import wordmark from '../public/brand/koyuncu-grup-klasik.png';

export const groupLogoUrl = wordmark.src;

export default function KoyuncuWordmark() {
  return <span className="group-wordmark">
    <Image src={wordmark} alt="Koyuncu Grup" loading="eager" unoptimized/>
  </span>;
}
