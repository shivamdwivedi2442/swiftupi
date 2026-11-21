import CheckoutPage from "@/components/checkout/CheckoutPage";

export const dynamic = "force-dynamic";

export default function PayPage({ params }) {
  return <CheckoutPage orderId={params.orderId} />;
}
