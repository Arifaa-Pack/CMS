import Image from "next/image";

/** The Arifa Pack three-leaf mark, in black (the CMS is black and white; the website uses the green original). */
export function BrandMark({ size, className = "" }: { size: number; className?: string }) {
  return <Image src="/images/arifa-leaf.png" alt="Arifa Pack" width={size} height={size} priority className={`shrink-0 select-none ${className}`} />;
}
