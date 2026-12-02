import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { promoteConfiguredAdmins } from "@/lib/auth";
import { getAppUrl, safeNextPath } from "@/lib/urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const allowedTypes = new Set(["signup", "email", "recovery", "magiclink", "email_change", "invite"]);

function hashFallbackResponse() {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Completing sign-in…</title>
</head>
<body>
<p>Completing sign-in…</p>
<script>
(function () {
  var raw = window.location.hash ? window.location.hash.slice(1) : "";
  var params = new URLSearchParams(raw);
  var error = params.get("error_description") || params.get("error");
  if (error) {
    window.location.replace("/login?error=" + encodeURIComponent(error));
    return;
  }
  if (params.get("access_token")) {
    window.location.replace("/login" + window.location.search + window.location.hash);
    return;
  }
  window.location.replace("/login?error=" + encodeURIComponent("Missing authentication code"));
})();
</script>
</body>
</html>`;

  return new NextResponse(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

export async function GET(request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const tokenHash = requestUrl.searchParams.get("token_hash");
  const rawType = requestUrl.searchParams.get("type") || "email";
  const type = allowedTypes.has(rawType) ? rawType : "email";
  const next = safeNextPath(requestUrl.searchParams.get("next"));
  const appUrl = getAppUrl(request);

  const supabase = createSupabaseServerClient();

  try {
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) throw error;
    } else if (tokenHash) {
      const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
      if (error) throw error;
    } else {
      return hashFallbackResponse();
    }

    try {
      await promoteConfiguredAdmins();
    } catch {
      // Best effort.
    }

    return NextResponse.redirect(`${appUrl}${next}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Authentication failed";
    return NextResponse.redirect(`${appUrl}/login?error=${encodeURIComponent(message)}`);
  }
}
