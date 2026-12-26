"use client";

import React from 'react';

/** The desktop and lock screen share the original, edge-to-edge Kali artwork. */
export function KaliWallpaper({ className = '', fit = 'cover' }) {
  return (
    <img
      src="/wallpapers/kali-desktop.jpg"
      alt=""
      aria-hidden="true"
      draggable={false}
      decoding="async"
      fetchPriority="high"
      className={`h-full w-full bg-[#28539c] ${className}`}
      style={{ objectFit: fit }}
    />
  );
}

export default KaliWallpaper;
