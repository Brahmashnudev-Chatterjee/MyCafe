export default function LoadingSkeleton({ lines = 3, compact = false, label = "Loading Café Rasa" }) {
  return (
    <div className={`loading-skeleton${compact ? " loading-skeleton-compact" : ""}`} role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {Array.from({ length: lines }, (_, index) => <span className="skeleton-line" key={index} />)}
    </div>
  );
}
