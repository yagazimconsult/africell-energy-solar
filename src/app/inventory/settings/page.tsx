"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { useInv } from "@/components/inventory/InventoryShell";
import { Alert, Card, ErrorBox, Field, FormSection, Loading, PageHeader, Spinner, btnPrimary, inputCls } from "@/components/inventory/ui";
import { errorMessage, useQuery } from "@/lib/inventory/hooks";
import { fetchLagosContact, saveLagosContact } from "@/lib/inventory/settings";
import { normalisePhone, whatsappLink } from "@/lib/inventory/whatsapp";

export default function SettingsPage() {
  const { isAdmin } = useInv();
  const { data, error, loading, reload } = useQuery(fetchLagosContact, "settings");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  useEffect(() => {
    if (data) {
      setName(data.name);
      setPhone(data.phone);
    }
  }, [data]);

  if (!isAdmin) return <Alert tone="warn" title="Administrators only">You do not have access to settings.</Alert>;
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? "No data"} onRetry={reload} />;

  const digits = normalisePhone(phone);
  const valid = digits.length >= 11 && digits.length <= 15;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setMsg({ tone: "bad", text: "Enter the contact's name." });
    if (!valid) return setMsg({ tone: "bad", text: "Enter the WhatsApp number with the country code, e.g. +234 812 840 3570." });
    setBusy(true);
    setMsg(null);
    try {
      await saveLagosContact({ name, phone: `+${digits}` });
      setMsg({ tone: "ok", text: "Saved. New sale messages will go to this number." });
      reload();
    } catch (e2) {
      setMsg({ tone: "bad", text: errorMessage(e2) });
    }
    setBusy(false);
  }

  const test = `*Africell Aba – test message*\nThis is a test from the Aba inventory app. Sale records will be sent to this number.\n\n————————————\n\n*Africell 阿巴分店 – 测试消息*\n这是阿巴库存系统的测试消息。销售记录将发送到此号码。`;

  return (
    <>
      <PageHeader title="Settings" subtitle="Settings that apply to everyone using the inventory app." />
      <Card>
        <form onSubmit={save}>
          <FormSection title="WhatsApp sale notices" description="Each receipt has a “Send on WhatsApp” button. It opens WhatsApp with the sale written in English, then Chinese, addressed to this contact in Lagos.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Contact name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Mr Mark" /></Field>
              <Field label="WhatsApp number" hint="With country code, e.g. +234 812 840 3570"><input className={inputCls} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
            </div>
            {msg && <div className="mt-4"><Alert tone={msg.tone}>{msg.text}</Alert></div>}
            <div className="mt-5 flex flex-wrap gap-3">
              <button className={btnPrimary} disabled={busy}>{busy && <Spinner />} Save contact</button>
              {valid && (
                <a href={whatsappLink(phone, test)} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-ink hover:bg-slate-50">
                  <MessageCircle className="size-4 text-[#1faa59]" /> Send a test message
                </a>
              )}
            </div>
          </FormSection>
        </form>
      </Card>
    </>
  );
}
