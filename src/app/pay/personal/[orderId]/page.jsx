import PersonalCheckoutPage from "@/components/checkout/PersonalCheckoutPage";

export const dynamic = "force-dynamic";

export default function PersonalPayPage({ params }) {
  return <PersonalCheckoutPage orderId={params.orderId} />;
}
