import { statusTone } from "@/lib/format";

interface StatusPillProps {
  label: string;
  tone?: string;
  className?: string;
}

export function StatusPill({ label, tone, className = "" }: StatusPillProps) {
  const resolvedTone = tone ?? statusTone(label);
  return (
    <span className={`pill pill-${resolvedTone} ${className}`.trim()}>
      <span className="pill-dot" />
      {label}
    </span>
  );
}
