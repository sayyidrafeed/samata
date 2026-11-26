import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils.ts";

const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md font-bold whitespace-nowrap transition-[background-color,border-color,color,box-shadow] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-green disabled:pointer-events-none disabled:opacity-55 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[1.1em]",
  {
    variants: {
      variant: {
        primary: "bg-green text-on-green hover:bg-green-hover",
        outline: "border-[1.5px] border-green bg-sheet text-green hover:bg-band",
        danger: "border-[1.5px] border-red bg-sheet text-red hover:bg-red-wash",
        ghost: "text-green hover:bg-band",
        link: "h-auto px-0 text-green underline underline-offset-4 hover:no-underline",
      },
      size: {
        default: "h-10 px-4 text-[0.9375rem]",
        sm: "h-8 px-3 text-sm",
        lg: "h-11 px-5 text-base",
      },
    },
    defaultVariants: { variant: "outline", size: "default" },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
