import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { handleApiError } from "@/lib/errors/api-response";

export async function POST(request: Request) {
  try {
    const response = await auth.handler(new Request(new URL("/api/auth/sign-out", request.url), {
      method: "POST", headers: request.headers,
    }));
    if (!response.ok) return response;

    const res = NextResponse.json(
      { success: true, data: { signedOut: true } },
      { status: 200 }
    );
    response.headers.getSetCookie().forEach((cookie) => {
      res.headers.append("set-cookie", cookie);
    });
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
