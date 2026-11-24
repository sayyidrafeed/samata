import type * as React from "react";
import { cn } from "@/lib/utils.ts";
import { fieldClass } from "./input.tsx";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(fieldClass, "field-sizing-content min-h-20 py-2 leading-relaxed", className)}
      {...props}
    />
  );
}

export { Textarea };
