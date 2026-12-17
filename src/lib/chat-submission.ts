export type ChatContact = { name: string; phone: string };

export async function saveChatEnquiry(contact: ChatContact, message: string, conversationId: string, followUp: boolean) {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(25000),
    body: JSON.stringify({
      from_name: contact.name,
      phone: contact.phone,
      message,
      conversation_id: conversationId,
      message_type: followUp ? "Follow-up" : "New enquiry",
    }),
  });
  if (!response.ok || (await response.json()).ok !== true) throw new Error("Could not save chat enquiry");
}
