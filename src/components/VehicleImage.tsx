import React, { useEffect, useState } from 'react';
import { Package } from 'lucide-react';

interface VehicleImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export const VehicleImage: React.FC<VehicleImageProps> = ({
  src,
  alt,
  className = '',
  fallbackLabel,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-slate-50 to-slate-200 text-slate-400 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Package className="w-10 h-10 mb-1.5 stroke-[1.5]" />
        {fallbackLabel && (
          <span className="text-xs font-medium text-slate-500 px-3 text-center truncate max-w-full">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
};
