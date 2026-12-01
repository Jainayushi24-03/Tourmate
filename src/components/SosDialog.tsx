"use client";

import { useEffect, useState } from "react";

import { AlertIcon, CloseIcon, MapPinIcon, SirenIcon } from "@/components/Icons";
import { formatCoordinates } from "@/lib/geo";
import type { Coordinates } from "@/lib/types";

interface SosDialogProps {
  open: boolean;
  sending: boolean;
  position: Coordinates | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function SosDialog({
  open,
  sending,
  position,
  onCancel,
  onConfirm,
}: SosDialogProps) {
  const [countdown, setCountdown] = useState(2);

  useEffect(() => {
    if (!open) return;
    setCountdown(2);
    const timer = window.setInterval(() => {
      setCountdown((current) => {
        if (current <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return current - 1;
      });
    }, 1_000);
    return () => window.clearInterval(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !sending) onCancel();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onCancel, open, sending]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onCancel}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sos-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="icon-button modal-close"
          onClick={onCancel}
          disabled={sending}
          aria-label="Close"
        >
          <CloseIcon />
        </button>

        <div className="modal-icon"><SirenIcon /></div>
        <h2 id="sos-title">Send emergency alert?</h2>
        <p>
          Your latest available location will be attached and a responder will
          be notified immediately.
        </p>

        <div className="modal-location">
          <MapPinIcon />
          <div>
            <strong>Latest location</strong>
            <small>
              {position
                ? formatCoordinates(position)
                : "No device location yet — last known server location will be used."}
            </small>
          </div>
        </div>

        <div className="modal-warning">
          <AlertIcon />
          <span>
            Only use SOS for a real emergency. A short delay helps prevent an
            accidental activation.
          </span>
        </div>

        <div className="modal-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={onCancel}
            disabled={sending}
          >
            Cancel
          </button>
          <button
            type="button"
            className="danger-button"
            onClick={onConfirm}
            disabled={sending || countdown > 0}
          >
            {sending
              ? "Sending…"
              : countdown > 0
                ? `Ready in ${countdown}s`
                : "Send SOS now"}
          </button>
        </div>
      </div>
    </div>
  );
}
