import { useId } from 'react'
import { cn } from '@/lib/utils'

interface ArticleCoverPlaceholderProps {
  compact?: boolean
  className?: string
}

/**
 * Editorial SVG placeholder displayed when an article does not have a cover image.
 * Scales cleanly from small dashboard thumbnails to 16:9 featured cards.
 */
export function ArticleCoverPlaceholder({
  compact = false,
  className,
}: ArticleCoverPlaceholderProps) {
  const patternId = useId()

  return (
    <div
      aria-hidden="true"
      className={cn(
        'relative flex items-center justify-center overflow-hidden bg-gradient-to-br from-primary/10 via-accent/70 to-secondary',
        className,
      )}
    >
      <svg
        viewBox={compact ? '0 0 80 48' : '0 0 320 180'}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-full w-full"
        preserveAspectRatio="xMidYMid slice"
      >
        {compact ? (
          <>
            <rect
              x="16"
              y="10"
              width="48"
              height="28"
              rx="4"
              className="fill-card/85 stroke-border"
              strokeWidth="1.25"
            />
            <rect x="22" y="16" width="16" height="10" rx="2" className="fill-primary/20" />
            <circle cx="27" cy="20" r="1.75" className="fill-primary/65" />
            <path
              d="M23.5 25L27.5 21.5L31 24L33.5 22L36.5 25H23.5Z"
              className="fill-primary/50"
            />
            <rect x="42" y="17" width="16" height="2.5" rx="1.25" className="fill-primary/35" />
            <rect
              x="42"
              y="22"
              width="12"
              height="2.5"
              rx="1.25"
              className="fill-muted-foreground/25"
            />
            <rect
              x="22"
              y="30"
              width="36"
              height="2.5"
              rx="1.25"
              className="fill-muted-foreground/20"
            />
          </>
        ) : (
          <>
            <defs>
              <pattern
                id={patternId}
                width="20"
                height="20"
                patternUnits="userSpaceOnUse"
              >
                <circle cx="2" cy="2" r="1" className="fill-primary/15" />
              </pattern>
            </defs>

            <rect width="320" height="180" fill={`url(#${patternId})`} />

            {/* Soft decorative accents */}
            <circle cx="58" cy="36" r="42" className="fill-primary/10" />
            <circle cx="272" cy="148" r="52" className="fill-primary/10" />

            {/* Stylized editorial page card */}
            <rect
              x="74"
              y="30"
              width="172"
              height="120"
              rx="12"
              className="fill-card/90 stroke-border"
              strokeWidth="1.5"
            />

            {/* Header strip inside stylized card */}
            <rect x="92" y="46" width="54" height="8" rx="4" className="fill-primary/35" />
            <rect
              x="92"
              y="60"
              width="136"
              height="6"
              rx="3"
              className="fill-muted-foreground/25"
            />
            <rect
              x="92"
              y="71"
              width="108"
              height="6"
              rx="3"
              className="fill-muted-foreground/20"
            />

            {/* Stylized image frame & mountain/pen motif */}
            <rect
              x="92"
              y="88"
              width="66"
              height="44"
              rx="6"
              className="fill-primary/12 stroke-primary/25"
              strokeWidth="1"
            />
            <circle cx="110" cy="103" r="4.5" className="fill-primary/55" />
            <path
              d="M98 126L112 112L124 121L135 111L152 126H98Z"
              className="fill-primary/45"
            />

            {/* Text lines beside frame */}
            <rect
              x="168"
              y="91"
              width="60"
              height="5"
              rx="2.5"
              className="fill-muted-foreground/25"
            />
            <rect
              x="168"
              y="102"
              width="52"
              height="5"
              rx="2.5"
              className="fill-muted-foreground/20"
            />
            <rect
              x="168"
              y="113"
              width="56"
              height="5"
              rx="2.5"
              className="fill-muted-foreground/20"
            />
            <rect x="168" y="124" width="38" height="5" rx="2.5" className="fill-primary/30" />
          </>
        )}
      </svg>
    </div>
  )
}
