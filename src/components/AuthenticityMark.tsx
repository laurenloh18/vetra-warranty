type MarkVariant = "success" | "pending" | "danger";

export function AuthenticityMark({
  variant = "success",
}: {
  variant?: MarkVariant;
}) {
  const stroke =
    variant === "success"
      ? "var(--authentic)"
      : variant === "pending"
        ? "var(--warn)"
        : "var(--danger)";

  return (
    <div
      className={`auth-mark auth-mark--${variant}`}
      aria-hidden
    >
      <span className="auth-mark__ring" />
      <span className="auth-mark__ring auth-mark__ring--late" />
      <svg
        className="auth-mark__icon"
        viewBox="0 0 96 96"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle
          cx="48"
          cy="48"
          r="44"
          stroke={stroke}
          strokeWidth="3"
          opacity="0.35"
        />
        {variant === "success" ? (
          <path
            className="auth-mark__check"
            d="M28 49.5L41.5 63L68 34"
            stroke={stroke}
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : variant === "pending" ? (
          <path
            d="M48 28v28M48 66h.01"
            stroke={stroke}
            strokeWidth="6"
            strokeLinecap="round"
          />
        ) : (
          <path
            d="M34 34l28 28M62 34L34 62"
            stroke={stroke}
            strokeWidth="6"
            strokeLinecap="round"
          />
        )}
      </svg>
    </div>
  );
}
