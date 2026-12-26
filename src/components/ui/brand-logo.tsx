import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";

interface BrandLogoProps {
  href?: string;
  collapsed?: boolean;
  variant?: "inline" | "stacked";
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function BrandLogo({
  href = "/",
  collapsed = false,
  variant = "inline",
  size = "md",
  className,
}: BrandLogoProps) {
  const heightClass =
    size === "sm" ? "h-6" : size === "lg" ? "h-10" : "h-8";
  const textClass =
    size === "sm"
      ? "text-[16px]"
      : size === "lg"
        ? "text-[22px]"
        : "text-[19px]";

  const inner =
    variant === "stacked" ? (
      <span className={cn("inline-flex items-center", className)}>
        <Image
          src="/images/sunodocs-logo-full.png"
          alt="SunoDocs — AI Document Tutor"
          width={256}
          height={224}
          priority
          className={cn(
            "w-auto object-contain",
            size === "lg" ? "h-28" : size === "sm" ? "h-16" : "h-20"
          )}
        />
      </span>
    ) : (
      <span className={cn("inline-flex items-center gap-2", className)}>
        <Image
          src={
            collapsed
              ? "/images/sunodocs-mark.png"
              : "/images/sunodocs-mark-wide.png"
          }
          alt="SunoDocs"
          width={collapsed ? 40 : 56}
          height={collapsed ? 40 : 36}
          priority
          className={cn(
            "shrink-0 object-contain",
            collapsed ? "h-8 w-8" : cn("w-auto", heightClass)
          )}
        />
        {!collapsed && (
          <span
            className={cn(
              "font-extrabold tracking-tight leading-none",
              textClass
            )}
          >
            <span className="text-[#162766]">Suno</span>
            <span className="text-[#4E46D6]">Docs</span>
          </span>
        )}
      </span>
    );

  if (!href) return inner;
  return (
    <Link href={href} className="inline-flex items-center rounded-xl">
      {inner}
    </Link>
  );
}
