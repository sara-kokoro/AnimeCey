import { useId } from "react";

/** Icône « blog » en couleurs (journal orange et blanc), utilisée sur l'accueil et dans la barre de navigation. */
export function BlogIcon({ className }: { className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-a`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FB923C" />
          <stop offset="1" stopColor="#DC2626" />
        </linearGradient>
      </defs>
      {/* feuille de derrière */}
      <rect x="8" y="3.5" width="21" height="21" rx="4.5" fill="#FBBF24" />
      {/* feuille principale */}
      <rect x="3" y="7" width="22" height="22" rx="4.5" fill="#FFFFFF" stroke="#9A3412" strokeWidth="2.4" />
      {/* photo */}
      <rect x="6.6" y="10.6" width="7.4" height="7.4" rx="2" fill={`url(#${id}-a)`} />
      {/* titre */}
      <rect x="16.4" y="10.8" width="5.6" height="2.8" rx="1.4" fill="#EA580C" />
      <rect x="16.4" y="15.2" width="5.6" height="2.8" rx="1.4" fill="#FDBA74" />
      {/* texte */}
      <rect x="6.6" y="20.6" width="15.4" height="2.6" rx="1.3" fill="#EA580C" />
      <rect x="6.6" y="24.6" width="9.6" height="2.6" rx="1.3" fill="#FDBA74" />
    </svg>
  );
}

export default BlogIcon;
