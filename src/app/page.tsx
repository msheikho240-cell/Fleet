"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function HomePage() {
  const router = useRouter();
  const [tracking, setTracking] = useState("");
  const [postcode, setPostcode] = useState("");

  const handleTrack = (e: React.FormEvent) => {
    e.preventDefault();
    if (tracking && postcode) {
      router.push(`/track?tracking=${encodeURIComponent(tracking)}&postcode=${encodeURIComponent(postcode)}`);
    }
  };

  return (
    <div className="min-h-screen">
      {/* Nav */}
      <nav className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-brand-600 rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-sm">D</span>
              </div>
              <span className="text-xl font-bold text-gray-900">DXP Courier</span>
            </div>
            <div className="flex items-center gap-6">
              <a href="#services" className="text-gray-600 hover:text-gray-900 text-sm font-medium">Services</a>
              <a href="#track" className="text-gray-600 hover:text-gray-900 text-sm font-medium">Track</a>
              <a href="#support" className="text-gray-600 hover:text-gray-900 text-sm font-medium">Support</a>
              <Link href="/login" className="bg-brand-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-brand-700 transition">
                Log In
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="bg-gradient-to-br from-brand-600 via-brand-700 to-brand-900 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24">
          <div className="max-w-2xl">
            <h1 className="text-5xl font-bold tracking-tight mb-6">
              From warehouse to doorstep.
            </h1>
            <p className="text-xl text-blue-100 mb-10">
              Fast, reliable delivery across the UK. Real-time tracking, photo proof of delivery, and dedicated driver teams.
            </p>
            <a href="#track" className="bg-white text-brand-700 px-8 py-3 rounded-lg font-semibold hover:bg-blue-50 transition inline-block">
              Track Your Delivery
            </a>
          </div>
        </div>
      </section>

      {/* Track */}
      <section id="track" className="py-16 bg-white">
        <div className="max-w-3xl mx-auto px-4">
          <h2 className="text-3xl font-bold text-center mb-2">Track a Delivery</h2>
          <p className="text-gray-500 text-center mb-8">Enter your tracking number and delivery postcode</p>
          <form onSubmit={handleTrack} className="bg-gray-50 rounded-2xl p-8 shadow-sm border border-gray-100">
            <div className="grid md:grid-cols-2 gap-4 mb-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tracking Number</label>
                <input
                  type="text"
                  placeholder="DXP-12345678"
                  value={tracking}
                  onChange={(e) => setTracking(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent outline-none"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Delivery Postcode</label>
                <input
                  type="text"
                  placeholder="HP18 9QQ"
                  value={postcode}
                  onChange={(e) => setPostcode(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent outline-none"
                  required
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full bg-brand-600 text-white py-3 rounded-lg font-semibold hover:bg-brand-700 transition"
            >
              Track Delivery
            </button>
          </form>
        </div>
      </section>

      {/* Services */}
      <section id="services" className="py-16 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4">
          <h2 className="text-3xl font-bold text-center mb-12">Our Services</h2>
          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                title: "Furniture Delivery",
                desc: "Safe, careful delivery of furniture items. Two-person teams available for heavy goods.",
                icon: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6",
              },
              {
                title: "Online Order Delivery",
                desc: "Fast last-mile delivery for e-commerce orders. Same-day and next-day options.",
                icon: "M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4",
              },
              {
                title: "Proof of Delivery",
                desc: "Photo proof for every delivery. Customers can verify their parcel arrived safely.",
                icon: "M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z M15 13a3 3 0 11-6 0 3 3 0 016 0z",
              },
            ].map((s) => (
              <div key={s.title} className="bg-white rounded-xl p-8 shadow-sm border border-gray-100">
                <div className="w-12 h-12 bg-brand-100 rounded-lg flex items-center justify-center mb-4">
                  <svg className="w-6 h-6 text-brand-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d={s.icon} />
                  </svg>
                </div>
                <h3 className="text-lg font-semibold mb-2">{s.title}</h3>
                <p className="text-gray-500 text-sm leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Support / FAQ */}
      <section id="support" className="py-16 bg-white">
        <div className="max-w-3xl mx-auto px-4">
          <h2 className="text-3xl font-bold text-center mb-12">Frequently Asked Questions</h2>
          {[
            { q: "How do I track my delivery?", a: "Enter your tracking number (starts with DXP or FH) and your delivery postcode in the tracking form above." },
            { q: "What areas do you deliver to?", a: "We deliver across the UK, with focused coverage in the South East and Midlands regions." },
            { q: "How do I see proof of delivery?", a: "Once delivered, the photo proof is available via the tracking page. Enter your tracking number and postcode to view." },
            { q: "What if my delivery failed?", a: "If delivery was attempted but unsuccessful, we will leave a card and attempt redelivery on the next business day. Contact us for special arrangements." },
            { q: "How do I contact support?", a: "Email us at info@dxpcourier.co.uk or use the contact form. We respond within 24 hours." },
          ].map((faq, i) => (
            <details key={i} className="group border-b border-gray-200 py-4">
              <summary className="flex justify-between items-center cursor-pointer list-none">
                <span className="font-medium text-gray-900">{faq.q}</span>
                <svg className="w-5 h-5 text-gray-400 group-open:rotate-180 transition" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </summary>
              <p className="mt-3 text-gray-500 text-sm leading-relaxed">{faq.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-gray-900 text-gray-400 py-12">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-brand-600 rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-sm">D</span>
              </div>
              <span className="text-white font-bold">DXP Courier</span>
            </div>
            <p className="text-sm">&copy; {new Date().getFullYear()} DXP Courier. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
