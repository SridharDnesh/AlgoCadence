import type { CSSProperties } from 'react';
import { CheckCircle2, Sparkles, Zap } from 'lucide-react';

export interface CelebrationState {
  title: string;
  subtitle: string;
  xpEarned: number;
  isSolved: boolean;
}

const SPARKLES = [
  { tx: '-26px', ty: '-22px', color: '#10b981' },
  { tx: '28px', ty: '-20px', color: '#38bdf8' },
  { tx: '-14px', ty: '-34px', color: '#f59e0b' },
  { tx: '16px', ty: '-32px', color: '#10b981' },
  { tx: '0px', ty: '-38px', color: '#a855f7' },
];

export function CelebrationToast({
  celebration,
}: {
  celebration: CelebrationState | null;
}) {
  if (!celebration) return null;

  return (
    <div className="pointer-events-none fixed bottom-20 right-4 z-50 md:bottom-6 md:right-6">
      <div className="animate-toast-in relative flex items-center gap-3 rounded-xl border border-emerald-500/35 bg-card px-4 py-3 shadow-2xl">
        {celebration.isSolved &&
          SPARKLES.map((s, idx) => (
            <span
              key={idx}
              style={
                {
                  '--tx': s.tx,
                  '--ty': s.ty,
                  backgroundColor: s.color,
                } as CSSProperties
              }
              className="animate-sparkle absolute left-6 top-3 h-2 w-2 rounded-full"
            />
          ))}

        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
          {celebration.isSolved ? (
            <Sparkles className="h-4 w-4" />
          ) : (
            <CheckCircle2 className="h-4 w-4" />
          )}
        </div>

        <div className="min-w-0">
          <p className="text-xs font-semibold text-foreground">{celebration.title}</p>
          <p className="text-[11px] text-muted-foreground">{celebration.subtitle}</p>
        </div>

        <div className="ml-2 flex items-center gap-1 rounded-md bg-sky-500/10 px-2 py-1 font-mono text-xs font-bold text-sky-500">
          <Zap className="h-3 w-3 fill-sky-500/30" />+{celebration.xpEarned}
        </div>
      </div>
    </div>
  );
}
