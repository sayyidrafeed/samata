import type * as React from "react";
import { cn } from "@/lib/utils.ts";

export const fieldClass =
  "w-full min-w-0 rounded-md border border-rule-strong bg-sheet px-3 text-base text-ink transition-[border-color,box-shadow] placeholder:text-ink-soft focus-visible:border-green focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-0 focus-visible:outline-green aria-invalid:border-red aria-invalid:outline-red disabled:opacity-55";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        fieldClass,
        "h-10 file:mr-3 file:h-full file:cursor-pointer file:border-0 file:border-r file:border-rule file:bg-band file:px-3 file:font-semibold file:text-ink",
        type === "file" && "px-0",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
