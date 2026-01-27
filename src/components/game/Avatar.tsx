
import React from 'react';

type AvatarProps = {
    seed: string;
    className?: string;
    size?: number;
};

export default function Avatar({ seed, className = '', size = 48 }: AvatarProps) {
    const src = `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(seed)}`;
    return (
        <div className={`rounded-full overflow-hidden bg-gray-700 border-2 border-white/20 ${className}`} style={{ width: size, height: size }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="avatar" className="w-full h-full object-cover" />
        </div>
    );
}
