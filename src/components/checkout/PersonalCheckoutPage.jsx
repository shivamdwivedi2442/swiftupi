import Link from "next/link";
import { AlertCircle } from "lucide-react";
import PersonalCheckoutClient from "@/components/checkout/PersonalCheckoutClient";
import {
  expirePersonalOrderIfNeeded,
  getPersonalOrder,
  toPublicPersonalOrder,
} from "@/lib/personal";

export default async function PersonalCheckoutPage({ orderId }) {
  let found = null;

  try {
    found = await getPersonalOrder(orderId);
  } catch {
    return (
      <InvalidOrder
        title="Checkout unavailable"
        message="The personal payment service is not configured yet. Please contact the receiver."
      />
    );
  }

  if (!found) {
    return (
      <InvalidOrder
        title="Payment link invalid"
        message="This personal payment link is invalid or has been removed."
      />
    );
  }

  if (!found.config) {
    return (
      <InvalidOrder
        title="Personal UPI not configured"
        message="The receiver has not finished setting up personal UPI receiving."
      />
    );
  }

  const order = await expirePersonalOrderIfNeeded(found.order);

  return <PersonalCheckoutClient order={toPublicPersonalOrder(order, found.config)} />;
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
