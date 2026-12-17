"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { saveChatEnquiry, type ChatContact } from "@/lib/chat-submission";
import { businessWhatsappUrl } from "@/lib/quote";
import { Arrow, WhatsAppIcon } from "./icons";

type ChatMessage = { id: number; text: string; side: "visitor" | "team"; whatsapp?: boolean };

export function FloatingChat() {
  const dialog = useRef<HTMLDialogElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");

  const [contact, setContact] = useState<ChatContact | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const submissionQueue = useRef<Promise<void>>(Promise.resolve());
  const conversationId = useRef("");
  const sequence = useRef(0);
  const history = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (history.current) history.current.scrollTop = history.current.scrollHeight;
  }, [messages]);
  useEffect(() => {
    if (contact && open) composer.current?.focus({ preventScroll: true });
  }, [contact, open]);

  function queueSubmission(details: ChatContact, text: string, followUp: boolean) {
    const reference = conversationId.current;
    // Save enquiries in order, independently of the scripted chat.
    submissionQueue.current = submissionQueue.current.then(async () => {
      try {
        await saveChatEnquiry(details, text, reference, followUp);
      } catch {
        console.warn("GoChat: enquiry storage unavailable. Check Google Sheets configuration.");
      }
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") || "").trim();
    const phone = String(data.get("phone") || "").trim();
    const text = String(data.get("message") || "").trim();
    if (!name) {
      setError("Please enter your name.");
      return;
    }
    if (!/^\+?[\d\s().-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, ""))) {
      setError("Please enter a valid phone number with your country code.");
      return;
    }
    const details = { name, phone };
    // Phones on a local HTTP network may lack randomUUID.
    conversationId.current = crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join("-");
    setContact(details);
    setError("");
    const initial: ChatMessage[] = text ? [{ id: ++sequence.current, text, side: "visitor" }] : [];
    const prompt = text ? "You can add more trip details here." : "Where would you like to go, and when?";
    initial.push({ id: ++sequence.current, side: "team", text: `Hi ${name}, I’m GoChat! I collect trip details for our team. ${prompt}` });
    setMessages(initial);
    queueSubmission(details, text, false);
  }

  function followUp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!contact || !draft.trim()) return;
    const text = draft.trim();
    const visitor: ChatMessage = { id: ++sequence.current, text, side: "visitor" };
    const reply: ChatMessage = { id: ++sequence.current, side: "team", whatsapp: true, text: whatsappUrl
      ? "For a quicker response, open WhatsApp and send your trip details to our team."
      : "You can add more trip details here." };
    setMessages((current) => [...current, visitor, reply]);
    setDraft("");
    queueSubmission(contact, text, true);
    composer.current?.focus();
  }

  const whatsappUrl = contact ? businessWhatsappUrl([
    "Hello GoChauffeur, I’d like to speak with your team.",
    `Name: ${contact.name}`, `Phone: ${contact.phone}`,
    ...messages.filter((message) => message.side === "visitor").map((message) => message.text),
  ].join("\n")) : null;

  return <>
    <button ref={launcher} type="button" className="chat-launcher" aria-label="Chat with GoChauffeur" aria-haspopup="dialog" aria-expanded={open} aria-controls="floating-chat" onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
      <Image className="chat-launcher-image" src="/images/illustrations/chatbota2.png" width={128} height={128} sizes="128px" alt="" priority />
    </button>
    <dialog ref={dialog} id="floating-chat" className="chat-dialog" data-lenis-prevent aria-labelledby="chat-title" onClose={() => { setOpen(false); launcher.current?.focus(); }} onClick={(event) => { if (event.target === dialog.current) dialog.current.close(); }}>
      <div className="chat-panel">
        <header className={`chat-heading${contact ? " chat-heading-active" : ""}`}>
          {/* <span className="chat-eyebrow">GOCHAT · GOCHAUFFEUR</span> */}
          <button type="button" className="chat-close" aria-label="Close chat" onClick={() => dialog.current?.close()}>×</button>
          {contact ? <div className="chat-profile">
            <Image className="chat-avatar" src="/images/illustrations/chatbota2.png" width={48} height={48} alt="" />
            <div><h2 id="chat-title">GoChat</h2><p className="chat-online"><span aria-hidden="true" />Online · Automated assistant</p></div>
          </div> : <h2 id="chat-title">A great trip starts<br />with a hello<span className="green-period">.</span></h2>}
          {/* <p>Leave a message for our team. GoChat sends automatic acknowledgements; a team member will follow up by phone.</p> */}
        </header>
        {contact ? <>
          <div ref={history} className="chat-history" role="log" aria-label="Conversation with GoChat" aria-live="polite" aria-relevant="additions text">
            {messages.map((message) => <div key={message.id} className={`chat-bubble chat-bubble-${message.side}`}>
              <span className="chat-bubble-author">{message.side === "visitor" ? "You" : "GoChat · Automatic reply"}</span>
              <p>{message.text}</p>
              {message.whatsapp && whatsappUrl && <a className="chat-whatsapp" href={whatsappUrl} target="_blank" rel="noopener noreferrer"><WhatsAppIcon /><span>Chat with our team</span><Arrow diagonal /></a>}
            </div>)}
          </div>
          <form className="chat-composer" onSubmit={followUp}>
            <label className="sr-only" htmlFor="chat-follow-up">Your message</label>
            <input ref={composer} id="chat-follow-up" value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && event.nativeEvent.isComposing) event.preventDefault(); }} placeholder="Type a message…" maxLength={2000} required autoComplete="off" />
            <button type="submit" className="chat-send" aria-label="Send message" disabled={!draft.trim()}><svg className="icon" width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13" /></svg></button>
          </form>
        </> : <form className="chat-form" onSubmit={submit}>
          <label htmlFor="chat-name">Your name<input id="chat-name" name="name" autoComplete="name" placeholder="What should we call you?" required maxLength={100} /></label>
          <label htmlFor="chat-phone">Phone number<input id="chat-phone" name="phone" type="tel" autoComplete="tel" placeholder="e.g. +94 77 123 4567" required maxLength={30} aria-describedby="chat-phone-hint" /><span id="chat-phone-hint" className="small-note">Include your country code.</span></label>
          <label htmlFor="chat-message">Your message <span className="chat-optional">(optional)</span><textarea id="chat-message" name="message" placeholder="Your dates, destinations or anything on your mind…" rows={3} maxLength={2000} /></label>
          {error && <p className="field-error" role="alert">{error}</p>}
          <button type="submit" className="action chat-submit"><span>Start chat</span><Arrow diagonal /></button>
          {/* <p className="small-note chat-privacy">We’ll email your name, phone number and messages to our team so they can respond. <Link href="/privacy" onClick={() => dialog.current?.close()}>Privacy notice</Link></p> */}
        </form>}
      </div>
    </dialog>
  </>;
}
