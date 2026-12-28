export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-extrabold text-[15px] shadow-sm shrink-0"
        style={{ background: 'linear-gradient(110deg, #5b3019, #a66b42)' }}
      >
        CF
      </div>
      {!compact && (
        <div>
          <div className="app-title leading-none text-[#17395d] tracking-tight">
            CHIT<span className="text-[#754426]">FLOW</span>
          </div>
          <p className="text-[10px] font-bold uppercase tracking-[1.8px] text-[#71839a] mt-0.5">
            Admin Console
          </p>
        </div>
      )}
    </div>
  );
}

