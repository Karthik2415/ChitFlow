export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <img
        src="/chitflow-logo.png"
        alt="CHITFLOW logo"
        className="w-10 h-10 rounded-xl object-contain shrink-0 shadow-sm bg-[#fff8ee]"
      />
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
