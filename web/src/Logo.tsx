/** A rice ball. The same drawing is in logo.svg, for the page icon. */
export const Logo = ({ size = 20 }: { size?: number }) => (
  <svg className="logo" width={size} height={size} viewBox="0 0 32 32" aria-hidden>
    <path d="M12.6 5.2a4.2 4.2 0 0 1 6.8 0l9 14.6c2.2 3.8-.2 8.2-4.4 8.2H8c-4.2 0-6.6-4.4-4.4-8.2z" fill="currentColor" />
    <rect x="10.5" y="19" width="11" height="9" rx="2.5" fill="#e8a857" />
  </svg>
)
