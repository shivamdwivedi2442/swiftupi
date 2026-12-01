import { NextResponse } from "next/server";
import { requireUserContext } from "@/lib/auth";
import { getPersonalConfig, handleGmailWebhook } from "@/lib/personal";
import { getAppUrl } from "@/lib/urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  const context = await requireUserContext();
  if (!context.ok) {
    return NextResponse.json({ error: context.error }, { status: context.status });
  }

  const config = await getPersonalConfig(context.user.id);
  if (!config) {
    return NextResponse.json(
      { error: "Set up your personal UPI configuration first" },
      { status: 404 },
    );
  }

  const result = await handleGmailWebhook({
    secret: config.webhook_secret,
    body: { test: true },
  });

  if (result.status !== 200) {
    return NextResponse.json(result.body, { status: result.status });
  }

  return NextResponse.json({
    ...result.body,
    webhook_url: `${getAppUrl(request)}/api/webhooks/gmail-payment`,
  });
}
