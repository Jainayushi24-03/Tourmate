import { ShieldIcon } from "@/components/Icons";

interface BrandProps {
  compact?: boolean;
}

export function Brand({ compact = false }: BrandProps) {
  return (
    <div className={`brand ${compact ? "brand-compact" : ""}`.trim()}>
      <span className="brand-mark">
        <ShieldIcon />
      </span>
      <span className="brand-text">
        <strong>TourMate</strong>
        {!compact && <small>Travel safe. Respond fast.</small>}
      </span>
    </div>
  );
}
