import Link from "next/link";
import { AlertCircle } from "lucide-react";
import CheckoutClient from "@/components/checkout/CheckoutClient";
import { expireOrderIfNeeded, getOrderWithMerchant, toPublicOrder } from "@/lib/orders";

export default async function CheckoutPage({ orderId }) {
  let found = null;

  try {
    found = await getOrderWithMerchant(orderId);
  } catch {
    return (
      <InvalidOrder
        title="Checkout unavailable"
        message="The payment service is not configured yet. Please contact the merchant."
      />
    );
  }

  if (!found) {
    return (
      <InvalidOrder
        title="Payment link invalid"
        message="This payment link is invalid or has been removed."
      />
    );
  }

  const order = await expireOrderIfNeeded(found.order);

  return <CheckoutClient order={toPublicOrder(order, found.merchant)} />;
}

function InvalidOrder({ title, message }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <AlertCircle className="mb-4 text-red-500" size={48} />
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="mt-2 max-w-sm text-sm text-muted">{message}</p>
      <Link
        href="/"
        className="mt-6 rounded-xl border border-border bg-card px-5 py-2.5 text-sm font-bold transition-colors hover:border-primary/40"
      >
        Back to SwiftUPI
      </Link>
    </div>
  );
}
