export function WelcomeAuthArt({ slide = 0 }: { slide?: number }) {
  if (slide === 1) {
    return (
      <svg viewBox="0 0 220 150" width="210" height="143" fill="none" aria-hidden="true">
        <circle cx="110" cy="76" r="56" fill="#F1F3F5" />
        <ellipse cx="110" cy="82" rx="82" ry="22" transform="rotate(-14 110 82)" stroke="#1A1F24" strokeWidth="1.8" strokeDasharray="5 4" />
        <rect x="64" y="48" width="92" height="58" rx="12" fill="#FFFFFF" stroke="#1A1F24" strokeWidth="2.4" />
        <rect x="76" y="64" width="20" height="14" rx="3" fill="#1A1F24" />
        <path d="M76 91h40M124 91h18" stroke="#1A1F24" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="152" cy="48" r="14" fill="#1A1F24" />
        <path d="M147 48l3.5 3.5 6.5-7" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M42 42l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#1A1F24" />
        <path d="M178 106l1.5 3.5 3.5 1.5-3.5 1.5-1.5 3.5-1.5-3.5-3.5-1.5 3.5-1.5z" fill="#9AA0A6" />
      </svg>
    );
  }
  if (slide === 2) {
    return (
      <svg viewBox="0 0 220 150" width="210" height="143" fill="none" aria-hidden="true">
        <circle cx="110" cy="75" r="54" fill="#F1F3F5" />
        <path d="M70 112V36h80v76l-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6z" fill="#FFFFFF" stroke="#1A1F24" strokeWidth="2.4" strokeLinejoin="round" />
        <line x1="86" y1="56" x2="134" y2="56" stroke="#1A1F24" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="86" y1="70" x2="122" y2="70" stroke="#9AA0A6" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="86" y1="84" x2="134" y2="84" stroke="#9AA0A6" strokeWidth="2.2" strokeLinecap="round" />
        <rect x="46" y="62" width="128" height="3" rx="1.5" fill="#1A1F24" />
        <circle cx="166" cy="40" r="10" fill="#1A1F24" />
        <path d="M162 40h8M166 36v8" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
        <path d="M44 106l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="#1A1F24" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 220 150" width="210" height="143" fill="none" aria-hidden="true">
      <circle cx="110" cy="76" r="54" fill="#F1F3F5" />
      <circle cx="62" cy="54" r="14" fill="#E5E7EB" />
      <ellipse cx="110" cy="84" rx="80" ry="20" transform="rotate(-12 110 84)" stroke="#9AA0A6" strokeWidth="2" />
      {/* Sketchy monochrome couple / family finance harmony */}
      <circle cx="96" cy="58" r="14" fill="#FFFFFF" stroke="#1A1F24" strokeWidth="2.4" />
      <path d="M76 108c0-18 8-30 20-30s20 12 20 30" fill="#1A1F24" />
      <circle cx="128" cy="62" r="12" fill="#FFFFFF" stroke="#1A1F24" strokeWidth="2.4" />
      <path d="M112 108c0-16 6-26 16-26s16 10 16 26" fill="#FFFFFF" stroke="#1A1F24" strokeWidth="2.4" />
      <path d="M90 56c3-3 9-3 12 0" stroke="#1A1F24" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="158" cy="48" r="11" fill="#1A1F24" />
      <text x="158" y="52" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="800" fontFamily="system-ui, sans-serif">
        Rp
      </text>
      <path d="M48 92l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#1A1F24" />
      <path d="M174 88l1.6 3.5 3.5 1.6-3.5 1.6-1.6 3.5-1.6-3.5-3.5-1.6 3.5-1.6z" fill="#9AA0A6" />
    </svg>
  );
}

export function HeroCardIllustration() {
  return (
    <svg viewBox="0 0 130 96" width="122" height="90" fill="none" aria-hidden="true" style={{ opacity: 0.88 }}>
      <rect x="26" y="18" width="84" height="54" rx="10" fill="rgba(12, 24, 28, 0.35)" stroke="rgba(255,255,255,0.65)" strokeWidth="1.8" />
      <rect x="38" y="34" width="18" height="12" rx="3" stroke="rgba(255,255,255,0.85)" strokeWidth="1.6" />
      <path d="M38 56h32M76 56h18" stroke="rgba(255,255,255,0.75)" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M62 46h28v38l-5-4-5 4-5-4-5 4-4-4-4 4z" fill="rgba(221, 214, 206, 0.92)" stroke="#0C181C" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M68 58h16M68 65h12" stroke="#0C181C" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M16 32l1.6 3.8 3.8 1.6-3.8 1.6-1.6 3.8-1.6-3.8-3.8-1.6 3.8-1.6z" fill="rgba(255,255,255,0.75)" />
      <circle cx="114" cy="14" r="3" fill="rgba(255,255,255,0.5)" />
    </svg>
  );
}

export function ReceiptHeaderIllustration() {
  return (
    <svg viewBox="0 0 180 96" width="170" height="90" fill="none" aria-hidden="true">
      <circle cx="90" cy="48" r="38" fill="rgba(66, 113, 126, 0.25)" />
      <circle cx="62" cy="40" r="11" fill="#3F6F7D" stroke="#DDD6CE" strokeWidth="1.8" />
      <path d="M44 78c0-15 8-24 18-24s18 9 18 24" fill="#1B2B31" stroke="#DDD6CE" strokeWidth="1.6" />
      <circle cx="118" cy="42" r="10" fill="#DDD6CE" stroke="#1B2B31" strokeWidth="1.6" />
      <path d="M102 78c0-14 7-22 16-22s16 8 16 22" fill="#3F6F7D" stroke="#DDD6CE" strokeWidth="1.6" />
      <rect x="76" y="10" width="28" height="22" rx="11" fill="#DDD6CE" />
      <path d="M84 21l4 4 8-8" stroke="#0C181C" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="90" cy="60" r="10" fill="#10B981" stroke="#0C181C" strokeWidth="1.6" />
      <text x="90" y="64" textAnchor="middle" fill="#FFFFFF" fontSize="9" fontWeight="800" fontFamily="system-ui, sans-serif">
        Rp
      </text>
    </svg>
  );
}

export function SharedKasIllustration() {
  return (
    <svg viewBox="0 0 88 76" width="76" height="66" fill="none" aria-hidden="true">
      <circle cx="44" cy="38" r="30" fill="rgba(12, 24, 28, 0.08)" />
      <rect x="20" y="28" width="48" height="32" rx="8" fill="#1B2B31" stroke="#0C181C" strokeWidth="1.8" />
      <path d="M20 38h48" stroke="#3F6F7D" strokeWidth="2" />
      <circle cx="44" cy="24" r="10" fill="#F4BE4F" stroke="#0C181C" strokeWidth="1.6" />
      <text x="44" y="27.5" textAnchor="middle" fill="#0C181C" fontSize="8" fontWeight="800" fontFamily="system-ui, sans-serif">
        Rp
      </text>
      <circle cx="66" cy="18" r="3" fill="#0C181C" opacity="0.35" />
      <path d="M16 18l1.4 3 3 1.4-3 1.4-1.4 3-1.4-3-3-1.4 3-1.4z" fill="#0C181C" opacity="0.5" />
    </svg>
  );
}
