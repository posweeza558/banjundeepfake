import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';

const AVATAR_TONES = [
  'bg-[#ebe5fd] text-[#4c32b8]',
  'bg-[#e6f0fb] text-[#1d5fa7]',
  'bg-[#e7f6ec] text-[#187042]',
  'bg-[#fef2e4] text-[#9a4b0b]',
  'bg-[#f5e7f5] text-[#832883]',
];

function getInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return 'U';
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function getToneIndex(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash + seed.charCodeAt(i)) % AVATAR_TONES.length;
  }
  return hash;
}

export function UserAvatar({
  src,
  name,
  size = 'md',
  isOnline,
  shape = 'circle',
}: {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'xl2';
  isOnline?: boolean;
  shape?: 'circle' | 'rounded';
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const dims = {
    xs: 'h-7 w-7 text-[11px]',
    sm: 'h-9 w-9 text-xs',
    md: 'h-11 w-11 text-sm',
    lg: 'h-14 w-14 text-base',
    xl: 'h-20 w-20 text-xl',
    xl2: 'h-28 w-28 text-2xl',
  }[size];

  const dotDims = {
    xs: 'h-2 w-2 border',
    sm: 'h-2.5 w-2.5 border-[1.5px]',
    md: 'h-3 w-3 border-2',
    lg: 'h-3.5 w-3.5 border-2',
    xl: 'h-4 w-4 border-2',
    xl2: 'h-5 w-5 border-2',
  }[size];

  const radiusClass = shape === 'rounded' ? 'rounded-xl' : 'rounded-full';
  const tone = AVATAR_TONES[getToneIndex(name || 'U')];
  const showImage = Boolean(src) && !imgFailed;

  return (
    <div className={`relative shrink-0 ${dims}`}>
      {showImage ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`h-full w-full object-cover bg-[#f0f0f4] ${radiusClass}`}
        />
      ) : (
        <div
          className={`flex h-full w-full items-center justify-center font-semibold select-none ${radiusClass} ${tone}`}
          aria-label={name}
        >
          {getInitials(name)}
        </div>
      )}
      {isOnline === true && (
        <span
          title="ออนไลน์"
          className={`absolute bottom-0 right-0 rounded-full border-white bg-[#12b76a] ${dotDims}`}
        />
      )}
    </div>
  );
}

export function CyberRescueLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#5b3fd4] text-white shadow-xs">
        <ShieldCheck className="h-5 w-5" />
      </div>
      {!compact && (
        <span className="text-[17px] font-semibold tracking-tight text-[#1f1f24]">
          CyberRescue
        </span>
      )}
    </div>
  );
}
