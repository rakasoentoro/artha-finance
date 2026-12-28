import { useId } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export type MascotMood = 'idle' | 'happy_income' | 'chill_expense' | 'scanning';

export interface ArthaMascotProps {
  mood?: MascotMood;
  size?: number;
  className?: string;
  label?: string;
  decorative?: boolean;
  interactive?: boolean;
}

export interface CategoryMascotAvatarProps {
  categoryId?: string;
  iconName?: string;
  type?: 'income' | 'expense' | 'transfer';
  size?: number;
  className?: string;
}

type CategoryVisualPreset = {
  bg: string;
  accent: string;
  body: string;
  cheek: string;
  prop:
    | 'food'
    | 'groceries'
    | 'housing'
    | 'utilities'
    | 'transport'
    | 'health'
    | 'lifestyle'
    | 'shopping'
    | 'education'
    | 'saving'
    | 'income'
    | 'transfer'
    | 'default';
};

const CATEGORY_PRESETS: Record<string, CategoryVisualPreset> = {
  food: { bg: '#FFF1E0', accent: '#F97316', body: '#FFD466', cheek: '#FDA4AF', prop: 'food' },
  groceries: { bg: '#FFEFE2', accent: '#EA580C', body: '#FFC83D', cheek: '#FB923C', prop: 'groceries' },
  housing: { bg: '#EAF2FF', accent: '#2563EB', body: '#FFD466', cheek: '#FDA4AF', prop: 'housing' },
  utilities: { bg: '#FFF8D6', accent: '#D97706', body: '#FFE07A', cheek: '#FB923C', prop: 'utilities' },
  transport: { bg: '#E6F8FA', accent: '#0891B2', body: '#FFD466', cheek: '#FDA4AF', prop: 'transport' },
  health: { bg: '#FFEBF0', accent: '#E11D48', body: '#FFD466', cheek: '#FB7185', prop: 'health' },
  lifestyle: { bg: '#E7F8F5', accent: '#0D9488', body: '#FFD466', cheek: '#FDA4AF', prop: 'lifestyle' },
  shopping: { bg: '#FFF2DB', accent: '#B45309', body: '#FFC83D', cheek: '#FB923C', prop: 'shopping' },
  education: { bg: '#EAF0FF', accent: '#0369A1', body: '#FFD466', cheek: '#FDA4AF', prop: 'education' },
  saving: { bg: '#E7FBF1', accent: '#059669', body: '#FFD866', cheek: '#FDA4AF', prop: 'saving' },
  income: { bg: '#E8FBF2', accent: '#10B981', body: '#FFC83D', cheek: '#FB923C', prop: 'income' },
  transfer: { bg: '#EEF2FF', accent: '#4F46E5', body: '#FFD466', cheek: '#FDA4AF', prop: 'transfer' },
  default: { bg: '#F5F1E8', accent: '#52525B', body: '#FFD466', cheek: '#FDA4AF', prop: 'default' },
};

function resolveCategoryPreset(
  categoryId?: string,
  iconName?: string,
  type?: 'income' | 'expense' | 'transfer'
): CategoryVisualPreset {
  if (type === 'transfer') return CATEGORY_PRESETS.transfer;

  const id = (categoryId ?? '').toLowerCase();
  const icon = (iconName ?? '').toLowerCase();

  if (id === 'cat-food' || icon === 'forkknife') return CATEGORY_PRESETS.food;
  if (id === 'cat-groceries' || icon === 'shoppingbasket') return CATEGORY_PRESETS.groceries;
  if (id === 'cat-housing' || icon === 'house') return CATEGORY_PRESETS.housing;
  if (id === 'cat-utilities' || icon === 'lightning') return CATEGORY_PRESETS.utilities;
  if (id === 'cat-transport' || icon === 'car') return CATEGORY_PRESETS.transport;
  if (id === 'cat-health' || icon === 'heartbeat') return CATEGORY_PRESETS.health;
  if (id === 'cat-lifestyle' || icon === 'filmstrip') return CATEGORY_PRESETS.lifestyle;
  if (id === 'cat-shopping' || icon === 'shoppingbag') return CATEGORY_PRESETS.shopping;
  if (id === 'cat-education' || icon === 'bookopen') return CATEGORY_PRESETS.education;
  if (id === 'cat-saving-alloc' || icon === 'piggybank') return CATEGORY_PRESETS.saving;
  if (
    type === 'income' ||
    id === 'cat-salary' ||
    id === 'cat-freelance' ||
    id === 'cat-invest-yield' ||
    id === 'cat-bonus' ||
    id === 'cat-other-in' ||
    icon === 'briefcase' ||
    icon === 'laptop' ||
    icon === 'trendup' ||
    icon === 'gift'
  ) {
    return CATEGORY_PRESETS.income;
  }

  return CATEGORY_PRESETS.default;
}

function renderMiniProp(prop: CategoryVisualPreset['prop'], accent: string) {
  switch (prop) {
    case 'food':
      return (
        <g>
          <path d="M24 9.5C24 7.5 26 7.5 26 5.5" stroke={accent} strokeWidth="1.6" strokeLinecap="round" fill="none" />
          <path d="M28 9.5C28 7.8 29.6 7.8 29.6 6" stroke={accent} strokeWidth="1.4" strokeLinecap="round" fill="none" opacity="0.7" />
        </g>
      );
    case 'groceries':
      return (
        <g>
          <path d="M24 11C24 7.5 27.5 6.5 30.5 7.2C29.8 10.5 27.2 11.8 24 11Z" fill="#10B981" />
          <path d="M24 11C21.2 10.5 19.6 9 19.5 6.8C22 6.8 23.6 8.4 24 11Z" fill="#34D399" />
        </g>
      );
    case 'housing':
      return (
        <g>
          <path d="M13 13.5L24 6.5L35 13.5" stroke={accent} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </g>
      );
    case 'utilities':
      return (
        <g>
          <path d="M25.5 5.5L21 12.2H24.6L23 16.5L27.5 9.8H23.9L25.5 5.5Z" fill={accent} stroke="#FFFFFF" strokeWidth="0.6" strokeLinejoin="round" />
        </g>
      );
    case 'transport':
      return (
        <g>
          <rect x="16.5" y="7.5" width="15" height="4.8" rx="2.4" fill={accent} />
          <circle cx="20.5" cy="9.9" r="1.1" fill="#FFFFFF" opacity="0.9" />
          <circle cx="27.5" cy="9.9" r="1.1" fill="#FFFFFF" opacity="0.9" />
        </g>
      );
    case 'health':
      return (
        <g>
          <path
            d="M24 13.2C24 13.2 18.8 10 18.8 7.6C18.8 6.1 20.1 5 21.4 5C22.4 5 23.4 5.6 24 6.5C24.6 5.6 25.6 5 26.6 5C27.9 5 29.2 6.1 29.2 7.6C29.2 10 24 13.2 24 13.2Z"
            fill={accent}
          />
        </g>
      );
    case 'lifestyle':
      return (
        <g>
          <path d="M14 21C14 13.5 18.5 9 24 9C29.5 9 34 13.5 34 21" stroke={accent} strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <rect x="11.2" y="19.5" width="4.4" height="7.5" rx="2.2" fill={accent} />
          <rect x="32.4" y="19.5" width="4.4" height="7.5" rx="2.2" fill={accent} />
        </g>
      );
    case 'shopping':
      return (
        <g>
          <path d="M24 11L19.5 8L20.8 12.2L24 11Z" fill={accent} />
          <path d="M24 11L28.5 8L27.2 12.2L24 11Z" fill={accent} />
          <circle cx="24" cy="10.8" r="1.8" fill="#FDE68A" stroke={accent} strokeWidth="0.9" />
        </g>
      );
    case 'education':
      return (
        <g>
          <circle cx="20.2" cy="23.2" r="3.4" stroke={accent} strokeWidth="1.5" fill="none" />
          <circle cx="27.8" cy="23.2" r="3.4" stroke={accent} strokeWidth="1.5" fill="none" />
          <path d="M23.6 23.2H24.4" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
        </g>
      );
    case 'saving':
      return (
        <g>
          <circle cx="24" cy="9.5" r="4.5" fill="#10B981" stroke="#FFFFFF" strokeWidth="1.2" />
          <path d="M24 7.5V11.5M22.3 9.5H25.7" stroke="#FFFFFF" strokeWidth="1.3" strokeLinecap="round" />
        </g>
      );
    case 'income':
      return (
        <g>
          <path d="M24 5L25.4 8.6L29 10L25.4 11.4L24 15L22.6 11.4L19 10L22.6 8.6L24 5Z" fill={accent} />
          <circle cx="33" cy="11" r="1.8" fill="#FFC83D" />
        </g>
      );
    case 'transfer':
      return (
        <g>
          <path d="M19.5 9.2H28.5L26.2 7" stroke={accent} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M28.5 12.2H19.5L21.8 14.4" stroke={accent} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </g>
      );
    default:
      return (
        <g>
          <circle cx="24" cy="9.6" r="2.1" fill={accent} opacity="0.35" />
        </g>
      );
  }
}

/**
 * Custom inline SVG mascot representing Artha — a warm, friendly golden
 * coin-pouch / piggy-wallet companion with 4 expressive animated states.
 */
export function ArthaMascot({
  mood = 'idle',
  size = 64,
  className,
  label,
  decorative,
  interactive = false,
}: ArthaMascotProps) {
  const uid = useId().replace(/:/g, '');
  const prefersReducedMotion = useReducedMotion();
  const animateMotion = !prefersReducedMotion;

  const isDecorative = decorative ?? !label;
  const bodyGradId = `artha-body-${uid}`;
  const bellyGradId = `artha-belly-${uid}`;
  const coinGradId = `artha-coin-${uid}`;
  const earGradId = `artha-ear-${uid}`;
  const scanClipId = `artha-scan-clip-${uid}`;

  const bodyAnimate = animateMotion
    ? mood === 'happy_income'
      ? {
          y: [0, -8, 0, -4, 0],
          scaleX: [1, 0.94, 1.06, 0.98, 1],
          scaleY: [1, 1.07, 0.94, 1.03, 1],
        }
      : mood === 'chill_expense'
        ? {
            rotate: [-1.8, 1.8, -1.8],
            y: [0, -2, 0],
          }
        : mood === 'scanning'
          ? {
              y: [0, -2.5, 0],
              scale: [1, 1.02, 1],
            }
          : {
              y: [0, -3.5, 0],
              scaleY: [1, 1.02, 1],
              scaleX: [1, 0.99, 1],
            }
    : undefined;

  const bodyTransition =
    mood === 'happy_income'
      ? { duration: 1.9, repeat: Infinity, ease: 'easeInOut' as const }
      : mood === 'chill_expense'
        ? { duration: 3.4, repeat: Infinity, ease: 'easeInOut' as const }
        : mood === 'scanning'
          ? { duration: 2.2, repeat: Infinity, ease: 'easeInOut' as const }
          : { duration: 3.2, repeat: Infinity, ease: 'easeInOut' as const };

  return (
    <motion.span
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        flexShrink: 0,
        lineHeight: 0,
        userSelect: 'none',
      }}
      whileHover={interactive && animateMotion ? { scale: 1.07, rotate: -2 } : undefined}
      whileTap={interactive && animateMotion ? { scale: 0.94 } : undefined}
      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
      role={isDecorative ? undefined : 'img'}
      aria-label={isDecorative ? undefined : label}
      aria-hidden={isDecorative ? true : undefined}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{ overflow: 'visible' }}
      >
        <defs>
          <linearGradient id={bodyGradId} x1="22" y1="22" x2="98" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFE484" />
            <stop offset="52%" stopColor="#FFC83D" />
            <stop offset="100%" stopColor="#F2A91D" />
          </linearGradient>
          <linearGradient id={bellyGradId} x1="60" y1="54" x2="60" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFDF5" />
            <stop offset="100%" stopColor="#FFF4D1" />
          </linearGradient>
          <linearGradient id={coinGradId} x1="60" y1="10" x2="60" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFF19E" />
            <stop offset="55%" stopColor="#FFC83D" />
            <stop offset="100%" stopColor="#D9900B" />
          </linearGradient>
          <linearGradient id={earGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F7B72B" />
            <stop offset="100%" stopColor="#E69B14" />
          </linearGradient>
          <clipPath id={scanClipId}>
            <rect x="20" y="28" width="80" height="74" rx="34" />
          </clipPath>
        </defs>

        {/* Ground shadow */}
        <motion.ellipse
          cx="60"
          cy="107"
          rx="29"
          ry="5.5"
          fill="rgba(24, 24, 27, 0.14)"
          animate={
            animateMotion
              ? {
                  rx: mood === 'happy_income' ? [29, 21, 29, 25, 29] : [29, 26, 29],
                  opacity: mood === 'happy_income' ? [0.16, 0.08, 0.16, 0.11, 0.16] : [0.14, 0.1, 0.14],
                }
              : undefined
          }
          transition={bodyTransition}
        />

        {/* Main animated character group */}
        <motion.g
          style={{ transformOrigin: '60px 96px' }}
          animate={bodyAnimate}
          transition={bodyTransition}
        >
          {/* Peeking golden coin in slot (idle & happy) */}
          {(mood === 'idle' || mood === 'happy_income') && (
            <motion.g
              animate={
                animateMotion
                  ? mood === 'happy_income'
                    ? { y: [0, -7, 0], rotate: [0, -6, 6, 0] }
                    : { y: [0, -2, 0] }
                  : undefined
              }
              transition={{ duration: mood === 'happy_income' ? 1.4 : 3.2, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '60px 26px' }}
            >
              <circle cx="60" cy="24" r="12.5" fill={`url(#${coinGradId})`} stroke="#C98208" strokeWidth="2" />
              <circle cx="60" cy="24" r="8.2" stroke="#FFF4BE" strokeWidth="1.4" strokeDasharray="2 2" opacity="0.9" />
              <path d="M60 19.5V28.5M57.6 22.1H62.4" stroke="#B46E00" strokeWidth="1.7" strokeLinecap="round" />
            </motion.g>
          )}

          {/* Left clasp ear */}
          <path
            d="M31 38C25.5 29 29 19 37 22C42 24 44.5 29 45 34"
            fill={`url(#${earGradId})`}
            stroke="#C98208"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M34 33C32 28.5 33.8 24.5 37.5 26" stroke="#FFE9A3" strokeWidth="2.2" strokeLinecap="round" opacity="0.8" />

          {/* Right clasp ear */}
          <path
            d="M89 38C94.5 29 91 19 83 22C78 24 75.5 29 75 34"
            fill={`url(#${earGradId})`}
            stroke="#C98208"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M86 33C88 28.5 86.2 24.5 82.5 26" stroke="#FFE9A3" strokeWidth="2.2" strokeLinecap="round" opacity="0.8" />

          {/* Stubby left arm */}
          <motion.path
            d={
              mood === 'happy_income'
                ? 'M24 62C13 54 11 40 19 36C24 34 29 42 28 53'
                : 'M24 66C14 68 12 78 19 82C24 84 28 79 27 72'
            }
            fill="#F7B72B"
            stroke="#C98208"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ transformOrigin: '26px 66px' }}
            animate={
              animateMotion && mood === 'happy_income'
                ? { rotate: [-6, 10, -6] }
                : undefined
            }
            transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut' }}
          />

          {/* Stubby right arm (waves in chill_expense, cheers in happy_income) */}
          <motion.path
            d={
              mood === 'happy_income'
                ? 'M96 62C107 54 109 40 101 36C96 34 91 42 92 53'
                : mood === 'chill_expense'
                  ? 'M95 62C105 55 109 43 102 38C96 34 91 43 92 53'
                  : 'M96 66C106 68 108 78 101 82C96 84 92 79 93 72'
            }
            fill="#F7B72B"
            stroke="#C98208"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ transformOrigin: '94px 62px' }}
            animate={
              animateMotion
                ? mood === 'chill_expense'
                  ? { rotate: [0, 14, -6, 12, 0] }
                  : mood === 'happy_income'
                    ? { rotate: [6, -10, 6] }
                    : undefined
                : undefined
            }
            transition={{
              duration: mood === 'chill_expense' ? 1.8 : 0.9,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          />

          {/* Tiny feet */}
          <ellipse cx="44" cy="99" rx="10" ry="6" fill="#E69B14" stroke="#C98208" strokeWidth="2" />
          <ellipse cx="76" cy="99" rx="10" ry="6" fill="#E69B14" stroke="#C98208" strokeWidth="2" />

          {/* Main rounded coin-pouch body */}
          <rect
            x="22"
            y="29"
            width="76"
            height="71"
            rx="33"
            fill={`url(#${bodyGradId})`}
            stroke="#C98208"
            strokeWidth="2.4"
          />

          {/* Soft top specular highlight */}
          <path
            d="M36 42C42 35 53 33 65 34"
            stroke="#FFF9DB"
            strokeWidth="3.8"
            strokeLinecap="round"
            opacity="0.72"
          />

          {/* Wallet coin slot detail on forehead */}
          <rect x="49" y="33.5" width="22" height="4.2" rx="2.1" fill="#A66504" opacity="0.65" />

          {/* Warm cream belly patch */}
          <ellipse cx="60" cy="79" rx="22" ry="15.5" fill={`url(#${bellyGradId})`} opacity="0.92" />
          {/* Cute stitch line on pouch belly */}
          <path
            d="M44 79C48 73 72 73 76 79"
            stroke="#E7C26B"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeDasharray="3 3"
          />

          {/* Rosy cheeks */}
          <ellipse cx="38" cy="67.5" rx="6.2" ry="3.8" fill="#FB923C" opacity="0.38" />
          <ellipse cx="82" cy="67.5" rx="6.2" ry="3.8" fill="#FB923C" opacity="0.38" />

          {/* Eyes by mood */}
          {mood === 'idle' && (
            <motion.g
              style={{ transformOrigin: '60px 58px' }}
              animate={
                animateMotion
                  ? { scaleY: [1, 1, 1, 0.12, 1, 1] }
                  : undefined
              }
              transition={{ duration: 4.5, repeat: Infinity, times: [0, 0.45, 0.48, 0.52, 0.56, 1] }}
            >
              <circle cx="46" cy="58" r="5" fill="#18181B" />
              <circle cx="47.7" cy="56.2" r="1.8" fill="#FFFFFF" />
              <circle cx="74" cy="58" r="5" fill="#18181B" />
              <circle cx="75.7" cy="56.2" r="1.8" fill="#FFFFFF" />
            </motion.g>
          )}

          {mood === 'happy_income' && (
            <g>
              {/* Starry sparkle eyes */}
              <path
                d="M46 51.5L47.7 55.9L52.2 57.6L47.7 59.3L46 63.7L44.3 59.3L39.8 57.6L44.3 55.9L46 51.5Z"
                fill="#18181B"
              />
              <circle cx="46" cy="57.6" r="1.7" fill="#FFF7D6" />
              <path
                d="M74 51.5L75.7 55.9L80.2 57.6L75.7 59.3L74 63.7L72.3 59.3L67.8 57.6L72.3 55.9L74 51.5Z"
                fill="#18181B"
              />
              <circle cx="74" cy="57.6" r="1.7" fill="#FFF7D6" />
            </g>
          )}

          {mood === 'chill_expense' && (
            <g>
              {/* Relaxed happy crescent eyes */}
              <path d="M40.5 59C42.2 54.5 49.8 54.5 51.5 59" stroke="#18181B" strokeWidth="3.2" strokeLinecap="round" fill="none" />
              <path d="M68.5 59C70.2 54.5 77.8 54.5 79.5 59" stroke="#18181B" strokeWidth="3.2" strokeLinecap="round" fill="none" />
            </g>
          )}

          {mood === 'scanning' && (
            <g>
              {/* Soft translucent visor */}
              <rect x="34" y="49" width="52" height="17" rx="8.5" fill="rgba(24, 24, 27, 0.14)" stroke="#0D9488" strokeWidth="1.6" />
              <motion.g
                animate={animateMotion ? { x: [-2.8, 2.8, -2.8] } : undefined}
                transition={{ duration: 1.9, repeat: Infinity, ease: 'easeInOut' }}
              >
                <circle cx="46" cy="57.5" r="4.6" fill="#18181B" />
                <circle cx="47.5" cy="55.9" r="1.6" fill="#67E8F9" />
                <circle cx="74" cy="57.5" r="4.6" fill="#18181B" />
                <circle cx="75.5" cy="55.9" r="1.6" fill="#67E8F9" />
              </motion.g>
            </g>
          )}

          {/* Mouths by mood */}
          {mood === 'idle' && (
            <path d="M52.5 66.5C55.5 70.5 64.5 70.5 67.5 66.5" stroke="#18181B" strokeWidth="2.8" strokeLinecap="round" fill="none" />
          )}

          {mood === 'happy_income' && (
            <g>
              <path d="M51 65.5C51 74 69 74 69 65.5Z" fill="#7C2D12" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
              <path d="M55.5 70.5C57.5 68.5 62.5 68.5 64.5 70.5C62.5 72.2 57.5 72.2 55.5 70.5Z" fill="#FB7185" />
            </g>
          )}

          {mood === 'chill_expense' && (
            <path d="M54 66.5C56.8 69.8 63.2 69.8 66 66.5" stroke="#18181B" strokeWidth="2.8" strokeLinecap="round" fill="none" />
          )}

          {mood === 'scanning' && (
            <path d="M55.5 69H64.5" stroke="#18181B" strokeWidth="2.6" strokeLinecap="round" />
          )}

          {/* Scanning laser sweep overlay */}
          {mood === 'scanning' && (
            <g clipPath={`url(#${scanClipId})`}>
              <motion.g
                animate={animateMotion ? { y: [-24, 34, -24] } : { y: 4 }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
              >
                <rect x="20" y="54" width="80" height="12" fill="rgba(16, 185, 129, 0.22)" />
                <line x1="20" y1="60" x2="100" y2="60" stroke="#10B981" strokeWidth="2.4" strokeLinecap="round" />
              </motion.g>
            </g>
          )}
        </motion.g>

        {/* Mood floating accents outside body */}
        {mood === 'happy_income' && (
          <g>
            <motion.path
              d="M21 20L22.8 24.4L27.2 26.2L22.8 28L21 32.4L19.2 28L14.8 26.2L19.2 24.4L21 20Z"
              fill="#10B981"
              animate={animateMotion ? { scale: [0.85, 1.2, 0.85], opacity: [0.75, 1, 0.75] } : undefined}
              transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '21px 26px' }}
            />
            <motion.path
              d="M99 18L100.6 22L104.6 23.6L100.6 25.2L99 29.2L97.4 25.2L93.4 23.6L97.4 22L99 18Z"
              fill="#FFC83D"
              animate={animateMotion ? { scale: [1.1, 0.75, 1.1], opacity: [1, 0.65, 1] } : undefined}
              transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '99px 23.6px' }}
            />
          </g>
        )}

        {mood === 'chill_expense' && (
          <motion.g
            animate={animateMotion ? { y: [0, -3.5, 0] } : undefined}
            transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
          >
            <circle cx="96" cy="24" r="10.5" fill="#10B981" stroke="#FFFFFF" strokeWidth="2.2" />
            <path d="M91.5 24.2L94.6 27.3L100.8 20.8" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </motion.g>
        )}

        {mood === 'scanning' && (
          <g stroke="#10B981" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <path d="M16 32V23H25" />
            <path d="M104 32V23H95" />
            <path d="M16 92V101H25" />
            <path d="M104 92V101H95" />
          </g>
        )}
      </svg>
    </motion.span>
  );
}

/**
 * Compact chibi mascot mini-avatar themed per transaction category.
 * Uses pure inline SVG with zero external image dependencies.
 */
export function CategoryMascotAvatar({
  categoryId,
  iconName,
  type,
  size = 40,
  className,
}: CategoryMascotAvatarProps) {
  const preset = resolveCategoryPreset(categoryId, iconName, type);

  return (
    <span
      className={className}
      aria-hidden="true"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.34),
        background: preset.bg,
        flexShrink: 0,
        lineHeight: 0,
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Ears */}
        <circle cx="15" cy="17.5" r="4.2" fill={preset.body} stroke="#C98208" strokeWidth="1.2" />
        <circle cx="33" cy="17.5" r="4.2" fill={preset.body} stroke="#C98208" strokeWidth="1.2" />

        {/* Mini chibi mascot head */}
        <rect x="11" y="14" width="26" height="22.5" rx="11" fill={preset.body} stroke="#C98208" strokeWidth="1.3" />
        {/* Soft highlight */}
        <path d="M16 19C18 16.5 22 16 25 16.4" stroke="#FFF9DB" strokeWidth="1.8" strokeLinecap="round" opacity="0.75" />

        {/* Cheeks */}
        <ellipse cx="16.8" cy="27.5" rx="2.7" ry="1.6" fill={preset.cheek} opacity="0.55" />
        <ellipse cx="31.2" cy="27.5" rx="2.7" ry="1.6" fill={preset.cheek} opacity="0.55" />

        {/* Eyes */}
        <circle cx="20.2" cy="23.5" r="1.9" fill="#18181B" />
        <circle cx="20.8" cy="22.8" r="0.65" fill="#FFFFFF" />
        <circle cx="27.8" cy="23.5" r="1.9" fill="#18181B" />
        <circle cx="28.4" cy="22.8" r="0.65" fill="#FFFFFF" />

        {/* Smile */}
        <path d="M21.2 28.5C22.6 30.3 25.4 30.3 26.8 28.5" stroke="#18181B" strokeWidth="1.5" strokeLinecap="round" fill="none" />

        {/* Category-themed mini prop */}
        {renderMiniProp(preset.prop, preset.accent)}
      </svg>
    </span>
  );
}
