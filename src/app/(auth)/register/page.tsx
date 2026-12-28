"use client";

import * as React from "react";
import Link from "next/link";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, ArrowRight, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { registerSchema, type RegisterInput } from "@/lib/validation/schemas";
import { SUPPORTED_LANGUAGES } from "@/constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Card } from "@/components/ui/card";

export default function RegisterPage() {
  const [showPassword, setShowPassword] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      preferredLanguage: "en-IN",
    },
  });

  const onSubmit = async (data: RegisterInput) => {
    setServerError(null);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.name,
          email: data.email,
          password: data.password,
          preferredLanguage: data.preferredLanguage,
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        success?: boolean;
        error?: { message?: string };
      } | null;

      if (!response.ok || !payload?.success) {
        setServerError(
          payload?.error?.message ??
            "Could not create account. Please try again."
        );
        return;
      }

      toast.success("Account created! Welcome to SunoDocs.");
      // Cross the authentication boundary with a fresh server session check.
      window.location.assign(new URL("/dashboard", window.location.origin).href);
    } catch {
      setServerError(
        "Unable to reach the server. Please check your connection and try again."
      );
    }
  };

  return (
    <Card className="p-7 sm:p-8 shadow-card">
      <div className="mb-6">
        <h2 className="text-2xl font-bold tracking-tight text-foreground">
          Create your account
        </h2>
        <p className="mt-1.5 text-sm text-muted">
          Start turning textbooks and PDFs into interactive study sessions.
        </p>
      </div>

      {serverError && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#f2d0d0] bg-error/70 p-3.5 text-xs leading-relaxed text-error-foreground"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div>
          <label
            htmlFor="reg-name"
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            Full name
          </label>
          <Input
            id="reg-name"
            autoComplete="name"
            placeholder="Aarav Sen"
            hasError={Boolean(errors.name)}
            {...register("name")}
          />
          {errors.name && (
            <p className="mt-1 text-xs text-error-foreground">
              {errors.name.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="reg-email"
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            Email address
          </label>
          <Input
            id="reg-email"
            type="email"
            autoComplete="email"
            placeholder="you@university.edu"
            hasError={Boolean(errors.email)}
            {...register("email")}
          />
          {errors.email && (
            <p className="mt-1 text-xs text-error-foreground">
              {errors.email.message}
            </p>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Preferred learning language
          </label>
          <Controller
            name="preferredLanguage"
            control={control}
            render={({ field }) => (
              <Select
                aria-label="Preferred learning language"
                value={field.value}
                onChange={field.onChange}
                options={SUPPORTED_LANGUAGES.map((l) => ({
                  value: l.code,
                  label: `${l.nativeLabel} (${l.label})`,
                }))}
              />
            )}
          />
        </div>

        <div>
          <label
            htmlFor="reg-password"
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            Password
          </label>
          <div className="relative">
            <Input
              id="reg-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              hasError={Boolean(errors.password)}
              className="pr-10"
              {...register("password")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-foreground cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
          {errors.password && (
            <p className="mt-1 text-xs text-error-foreground">
              {errors.password.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="reg-confirm"
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            Confirm password
          </label>
          <Input
            id="reg-confirm"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder="Re-enter your password"
            hasError={Boolean(errors.confirmPassword)}
            {...register("confirmPassword")}
          />
          {errors.confirmPassword && (
            <p className="mt-1 text-xs text-error-foreground">
              {errors.confirmPassword.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          size="lg"
          className="w-full"
          isLoading={isSubmitting}
        >
          Create account
          <ArrowRight className="h-4 w-4" />
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-medium text-primary hover:underline"
        >
          Sign in
        </Link>
      </p>
    </Card>
  );
}
