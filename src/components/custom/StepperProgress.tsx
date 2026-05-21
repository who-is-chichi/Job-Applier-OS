import { cn } from "@/lib/utils";
import { Icon } from "./Icon";

export interface Step {
  id: number;
  label: string;
  title: string;
  completed: boolean;
  active: boolean;
}

interface StepperProgressProps {
  steps: Step[];
}

export function StepperProgress({ steps }: StepperProgressProps) {
  return (
    <div className="flex flex-col gap-0">
      {steps.map((step, index) => (
        <div key={step.id} className="flex gap-4">
          {/* Line + circle column */}
          <div className="flex flex-col items-center">
            <div
              className={cn(
                "w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 transition-all",
                step.completed
                  ? "bg-primary"
                  : step.active
                  ? "bg-surface-container-lowest border-2 border-primary"
                  : "bg-surface-container border-2 border-outline-variant/40"
              )}
            >
              {step.completed ? (
                <Icon name="check" size={14} className="text-on-primary" />
              ) : (
                <span
                  className={cn(
                    "text-[11px] font-black",
                    step.active ? "text-primary" : "text-on-surface-variant"
                  )}
                >
                  {step.id}
                </span>
              )}
            </div>
            {index < steps.length - 1 && (
              <div
                className={cn(
                  "w-0.5 flex-1 my-1 min-h-6",
                  step.completed ? "bg-primary" : "bg-outline-variant/30"
                )}
              />
            )}
          </div>

          {/* Content */}
          <div className={cn("pb-6", index === steps.length - 1 && "pb-0")}>
            <p
              className={cn(
                "text-[10px] font-bold uppercase tracking-widest",
                step.active ? "text-primary" : step.completed ? "text-on-surface-variant" : "text-on-surface-variant/50"
              )}
            >
              Step {step.id}
            </p>
            <p
              className={cn(
                "text-sm mt-0.5",
                step.active ? "font-black text-on-surface" : step.completed ? "font-medium text-on-surface-variant" : "font-medium text-on-surface-variant/50"
              )}
            >
              {step.title}
            </p>
            {step.active && step.label && (
              <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">{step.label}</p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
