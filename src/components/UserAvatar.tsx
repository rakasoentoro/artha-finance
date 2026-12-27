import React from 'react';

interface UserAvatarProps {
  name: string;
  avatarUrl?: string | null;
  color?: string;
  size?: number;
  rounded?: 'full' | 'squircle';
  style?: React.CSSProperties;
}

export function UserAvatar({
  name,
  avatarUrl,
  color = '#3F6F7D',
  size = 36,
  rounded = 'full',
  style,
}: UserAvatarProps) {
  const initials = (name || 'A')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] ?? '')
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const borderRadius = rounded === 'squircle' ? Math.max(10, Math.round(size * 0.28)) : '9999px';

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        width={size}
        height={size}
        style={{
          width: size,
          height: size,
          borderRadius,
          objectFit: 'cover',
          display: 'block',
          flexShrink: 0,
          border: '1px solid rgba(255,255,255,0.16)',
          ...style,
        }}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius,
        background: color,
        color: '#FFFFFF',
        display: 'inline-grid',
        placeItems: 'center',
        fontSize: Math.max(11, Math.round(size * 0.36)),
        fontWeight: 700,
        letterSpacing: '-0.02em',
        flexShrink: 0,
        ...style,
      }}
    >
      {initials || 'A'}
    </span>
  );
}
