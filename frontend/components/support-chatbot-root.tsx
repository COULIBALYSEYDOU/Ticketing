"use client";

import dynamic from "next/dynamic";

const SupportChatbot = dynamic(
  () => import("./support-chatbot").then((mod) => mod.SupportChatbot),
  { ssr: false }
);

export function SupportChatbotRoot() {
  return <SupportChatbot />;
}
