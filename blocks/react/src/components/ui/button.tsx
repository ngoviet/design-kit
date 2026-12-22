import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

// Vòng focus: để luật :focus-visible chung trong index.css (viền đặc --focus) lo. Lớp ring-[3px] ring-ring/50 của shadcn chỉ được 2,19:1 ở
// nền sáng, 1,38:1 trên nút đỏ (đo 22/12/2026), nên đã bỏ: chép thêm thành phần shadcn thì bỏ outline-hidden và ring-* của nó.
// Hình khối (bo, viền, bóng, độ đậm, nhấn) theo token chất liệu của phong cách.
// Máy có chạm: mọi cỡ nút ít nhất 44×44 (any-pointer-coarse:min-*-11); máy chỉ có chuột giữ cỡ gốc. Cùng luật với --hit ở blocks/html/_base.css.
const buttonVariants = cva(
  "inline-flex any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11 shrink-0 items-center justify-center gap-2 rounded-(--r-btn) text-sm [corner-shape:var(--corner-btn)] [font-weight:var(--btn-weight)] whitespace-nowrap transition-[color,background-color,border-color,box-shadow,opacity,transform] disabled:pointer-events-none disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-55 aria-invalid:border-destructive active:not-aria-disabled:[transform:var(--btn-press)] [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // Nút có nền luôn có viền trong suốt: màu ép buộc (Windows) bỏ nền, chỉ còn viền để nhận ra nút.
        // Viền trong chỉ hiện ở bộ màu nhấn sáng (--accent-border, tokens/themes.css).
        default: "border-(length:--bw-ctl) border-[var(--accent-border,transparent)] bg-primary text-primary-foreground [box-shadow:var(--btn-shadow)] hover:bg-[color-mix(in_oklab,var(--accent),var(--text)_14%)] hover:[box-shadow:var(--btn-shadow-hover)]",
        destructive:
          "border-(length:--bw-ctl) border-transparent bg-destructive text-card [box-shadow:var(--btn-shadow)] hover:bg-[color-mix(in_oklab,var(--bad),var(--text)_14%)]",
        outline:
          "border-(length:--bw-ctl) border-input bg-card [box-shadow:var(--btn-shadow)] hover:bg-accent hover:text-accent-foreground hover:[box-shadow:var(--btn-shadow-hover)]",
        secondary:
          "border-(length:--bw-ctl) border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost:
          "hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-5 py-2 has-[>svg]:px-4",
        xs: "h-6 gap-1 px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "h-10 px-6 has-[>svg]:px-4",
        icon: "size-10",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
