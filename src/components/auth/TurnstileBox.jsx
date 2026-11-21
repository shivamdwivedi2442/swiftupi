"use client";

import { Turnstile } from "@marsidev/react-turnstile";

export default function TurnstileBox({ onToken, resetKey = 0 }) {
  const siteKey =
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "1x00000000000000000000AA";

  return (
    <div className="flex justify-center">
      <Turnstile
        key={resetKey}
        siteKey={siteKey}
        options={{ theme: "dark" }}
        onSuccess={(token) => onToken(token)}
        onExpire={() => onToken("")}
        onError={() => onToken("")}
      />
    </div>
  );
}
