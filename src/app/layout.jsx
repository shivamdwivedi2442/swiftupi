import "./globals.css";

export const metadata = {
  title: "SwiftUPI - UPI Payments for Developers",
  description:
    "SwiftUPI is a developer-first UPI payment gateway with HMAC-signed webhooks and hosted checkout.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-background text-text antialiased">{children}</body>
    </html>
  );
}
