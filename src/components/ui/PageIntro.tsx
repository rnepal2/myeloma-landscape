export function PageIntro({
  title,
  copy,
  compact = false,
}: {
  title: string;
  copy: string;
  compact?: boolean;
}) {
  return (
    <div className={compact ? "mb-6 sm:mb-9 max-w-4xl" : "mb-12 max-w-4xl"}>
      <h1
        className={`m-0 text-balance [font-family:Newsreader] ${compact ? "text-3xl sm:text-[46px]" : "text-5xl sm:text-[54px]"} font-medium leading-[1.04] tracking-[-0.035em] text-[#0b292f]`}
      >
        {title}
      </h1>
      <p className="mt-4 max-w-2xl text-[15px] leading-7 text-[#65797b]">
        {copy}
      </p>
    </div>
  );
}
