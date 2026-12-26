import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth/auth";
import { codeToPrismaLang } from "@/lib/auth/session";
import { handleApiError } from "@/lib/errors/api-response";

const registerBodySchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
  preferredLanguage: z.enum(["en-IN", "bn-IN", "hi-IN"]).default("en-IN"),
});

export async function POST(request: Request) {
  try {
    const raw = await request.json();
    const parsed = registerBodySchema.parse(raw);

    const response = await auth.api.signUpEmail({
      asResponse: true,
      headers: request.headers,
      body: {
        name: parsed.name,
        email: parsed.email,
        password: parsed.password,
        preferredLanguage: codeToPrismaLang(parsed.preferredLanguage),
      },
    });

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "REGISTER_FAILED",
            message:
              (data as { message?: string } | null)?.message ??
              "Could not create account. Email may already be registered.",
          },
        },
        { status: response.status }
      );
    }

    const res = NextResponse.json({ success: true, data }, { status: 201 });
    response.headers.getSetCookie().forEach((cookie) => {
      res.headers.append("set-cookie", cookie);
    });
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
