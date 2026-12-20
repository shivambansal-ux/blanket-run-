export function BrandLogo({ compact = false, className = '' }) {
  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      <div className="relative h-10 w-10 rounded-xl bg-gradient-to-br from-blue-500 via-teal-400 to-orange-400 p-[1.5px] shadow-lg shadow-blue-900/40 shrink-0">
        <div className="h-full w-full rounded-[10.5px] bg-[#081020] flex items-center justify-center">
          <svg viewBox="0 0 32 32" className="h-6 w-6" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M5 17C5 11.477 9.477 7 15 7H22C24.761 7 27 9.239 27 12V12C27 14.761 24.761 17 22 17H11" stroke="url(#br_g1)" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M27 17C27 21.418 23.418 25 19 25H9C6.791 25 5 23.209 5 21V21C5 18.791 6.791 17 9 17H21" stroke="url(#br_g2)" strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="23.5" cy="12" r="2" fill="#FB923C" />
            <defs>
              <linearGradient id="br_g1" x1="5" y1="7" x2="27" y2="17" gradientUnits="userSpaceOnUse">
                <stop stopColor="#38BDF8" />
                <stop offset="1" stopColor="#14B8A6" />
              </linearGradient>
              <linearGradient id="br_g2" x1="5" y1="25" x2="27" y2="17" gradientUnits="userSpaceOnUse">
                <stop stopColor="#F97316" />
                <stop offset="1" stopColor="#3B82F6" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className="font-display font-extrabold tracking-tight text-white text-[16px]">
            BLANKET <span className="bg-gradient-to-r from-sky-400 via-teal-300 to-orange-400 bg-clip-text text-transparent">RUN</span>
          </div>
          <div className="text-[10px] tracking-[0.14em] uppercase text-slate-400 font-medium">
            Smart Relief Logistics
          </div>
        </div>
      )}
    </div>
  );
}
