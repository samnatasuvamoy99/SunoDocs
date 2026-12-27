import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { loginSchema } from "@/lib/validation/schemas";
import { handleApiError } from "@/lib/errors/api-response";

export async function POST(request: Request) {
  const started = performance.now();
  try {
    const raw = await request.json();
    const parsed = loginSchema.parse(raw);

    const response = await auth.api.signInEmail({
      asResponse: true,
      headers: request.headers,
      body: {
        email: parsed.email,
        password: parsed.password,
      },
    });

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "INVALID_CREDENTIALS",
            message:
              (data as { message?: string } | null)?.message ??
              "Invalid email or password.",
          },
        },
        { status: response.status }
      );
    }

    const res = NextResponse.json({ success: true, data }, { status: 200 });
    res.headers.set("Server-Timing", `login;dur=${(performance.now() - started).toFixed(1)}`);
    response.headers.getSetCookie().forEach((cookie) => {
      res.headers.append("set-cookie", cookie);
    });
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
