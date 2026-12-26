import { useMemo } from 'react';
import { encode } from 'uqr';

export function QrCode({ text, size = 220, className = '' }: { text: string; size?: number; className?: string }) {
  const { data, size: n } = useMemo(() => encode(text, { ecc: 'M', border: 1 }), [text]);
  const path = useMemo(() => {
    let d = '';
    data.forEach((row, y) => {
      row.forEach((on, x) => {
        if (on) d += `M${x},${y}h1v1h-1z`;
      });
    });
    return d;
  }, [data]);
  return (
    <svg
      viewBox={`0 0 ${n} ${n}`}
      width={size}
      height={size}
      role="img"
      aria-label={`QR code for ${text}`}
      className={`rounded-2xl border-[3px] border-ink bg-paper p-1 shadow-chunky ${className}`}
      shapeRendering="crispEdges"
    >
      <path d={path} fill="var(--color-ink)" />
    </svg>
  );
}
