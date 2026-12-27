export function WelcomeAuthArt({ slide = 0 }: { slide?: number }) {
  if (slide === 1) {
    return (
      <svg viewBox="0 0 220 142" width="196" height="126" fill="none" aria-hidden="true">
        <circle cx="110" cy="72" r="52" fill="rgba(12, 24, 28, 0.24)" />
        <ellipse cx="110" cy="78" rx="80" ry="20" transform="rotate(-14 110 78)" stroke="rgba(221, 214, 206, 0.55)" strokeWidth="1.8" strokeDasharray="5 4" />
        <rect x="64" y="44" width="92" height="56" rx="12" fill="#132329" stroke="#DDD6CE" strokeWidth="2.2" />
        <rect x="76" y="59" width="20" height="14" rx="3" fill="#F4BE4F" />
        <path d="M76 86h40M124 86h18" stroke="#DDD6CE" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="152" cy="44" r="14" fill="#DDD6CE" />
        <path d="M147 44l3.5 3.5 6.5-7" stroke="#0C181C" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M42 38l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#DDD6CE" />
        <path d="M178 102l1.5 3.5 3.5 1.5-3.5 1.5-1.5 3.5-1.5-3.5-3.5-1.5 3.5-1.5z" fill="rgba(255,255,255,0.65)" />
      </svg>
    );
  }
  if (slide === 2) {
    return (
      <svg viewBox="0 0 220 142" width="196" height="126" fill="none" aria-hidden="true">
        <circle cx="110" cy="71" r="50" fill="rgba(12, 24, 28, 0.24)" />
        <path d="M70 108V34h80v74l-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6z" fill="#DDD6CE" stroke="#0C181C" strokeWidth="2.2" strokeLinejoin="round" />
        <line x1="86" y1="53" x2="134" y2="53" stroke="#0C181C" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="86" y1="67" x2="122" y2="67" stroke="#43565E" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="86" y1="81" x2="134" y2="81" stroke="#43565E" strokeWidth="2.2" strokeLinecap="round" />
        <rect x="46" y="60" width="128" height="3" rx="1.5" fill="#F4BE4F" />
        <circle cx="166" cy="38" r="10" fill="#0C181C" stroke="#DDD6CE" strokeWidth="1.6" />
        <path d="M162 38h8M166 34v8" stroke="#DDD6CE" strokeWidth="2" strokeLinecap="round" />
        <path d="M44 102l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="#DDD6CE" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 220 142" width="196" height="126" fill="none" aria-hidden="true">
      <circle cx="110" cy="72" r="50" fill="rgba(12, 24, 28, 0.24)" />
      <circle cx="62" cy="50" r="13" fill="rgba(221, 214, 206, 0.22)" />
      <ellipse cx="110" cy="80" rx="78" ry="19" transform="rotate(-12 110 80)" stroke="rgba(221, 214, 206, 0.55)" strokeWidth="2" />
      {/* Sketchy family finance harmony in hero slate-teal & warm stone */}
      <circle cx="96" cy="54" r="13.5" fill="#DDD6CE" stroke="#0C181C" strokeWidth="2.2" />
      <path d="M76 104c0-18 8-30 20-30s20 12 20 30" fill="#0C181C" stroke="#DDD6CE" strokeWidth="1.6" />
      <circle cx="128" cy="58" r="12" fill="#FFFFFF" stroke="#0C181C" strokeWidth="2.2" />
      <path d="M112 104c0-16 6-26 16-26s16 10 16 26" fill="#DDD6CE" stroke="#0C181C" strokeWidth="2.2" />
      <path d="M90 52c3-3 9-3 12 0" stroke="#0C181C" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="158" cy="44" r="11.5" fill="#F4BE4F" stroke="#0C181C" strokeWidth="1.8" />
      <text x="158" y="48" textAnchor="middle" fill="#0C181C" fontSize="10.5" fontWeight="800" fontFamily="system-ui, sans-serif">
        Rp
      </text>
      <path d="M48 88l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#DDD6CE" />
      <path d="M174 84l1.6 3.5 3.5 1.6-3.5 1.6-1.6 3.5-1.6-3.5-3.5-1.6 3.5-1.6z" fill="rgba(255,255,255,0.7)" />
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
