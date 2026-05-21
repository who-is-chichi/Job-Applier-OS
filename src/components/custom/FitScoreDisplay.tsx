interface FitScoreDisplayProps {
  score: number;
  size?: "sm" | "md" | "lg";
}

export function FitScoreDisplay({ score, size = "md" }: FitScoreDisplayProps) {
  const scoreSize = { sm: "text-2xl", md: "text-3xl", lg: "text-4xl" }[size];
  const labelSize = { sm: "text-[8px]", md: "text-[9px]", lg: "text-[10px]" }[size];

  return (
    <div className="flex flex-col items-center justify-center">
      <span className={`${scoreSize} font-black text-on-tertiary-container leading-none`}>
        {score}
      </span>
      <span className={`${labelSize} font-bold uppercase tracking-widest text-on-tertiary-container/70 mt-0.5`}>
        Fit Score
      </span>
    </div>
  );
}
