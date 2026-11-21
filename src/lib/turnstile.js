export async function verifyTurnstile(token, request) {
  const secret = process.env.TURNSTILE_SECRET_KEY;

  if (!secret) {
    return { success: true, skipped: true };
  }

  if (!token) {
    return { success: false, error: "Please complete the Turnstile verification." };
  }

  const body = new URLSearchParams();
  body.set("secret", secret);
  body.set("response", token);

  const forwarded = request?.headers?.get("x-forwarded-for");
  if (forwarded) body.set("remoteip", forwarded.split(",")[0].trim());

  try {
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      { method: "POST", body },
    );
    const data = await response.json();
    if (!data.success) {
      return {
        success: false,
        error: "Turnstile verification failed. Please try again.",
        codes: data["error-codes"] || [],
      };
    }
    return { success: true };
  } catch {
    return { success: false, error: "Could not verify Turnstile. Please try again." };
  }
}
