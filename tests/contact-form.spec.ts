// What the contact form sends, and what a visitor reads when it cannot. The
// real action runs here with a stand-in for the central ingest that refuses
// what the real one refuses: no email and no message, or a malformed email.
// Needs no browser.
import { test, expect } from "@playwright/test";
import { createIngestAction } from "@reddoorla/maintenance/forms";
import { contactActionOptions } from "../src/lib/server/contact-action";

const replyCopy = { subject: "Thanks" };
const refused = /complete email address or phone number.*210\.905\.0500/;

type Event = Parameters<ReturnType<typeof createIngestAction>>[0];

async function submit(fields: Record<string, string>, config = { url: "https://ingest.test/x" }) {
  const sent: Record<string, unknown>[] = [];
  const fetch = async (_url: unknown, init: { body: string }) => {
    const body = JSON.parse(init.body);
    sent.push(body);
    const email = body.email?.trim();
    const ok = email ? /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) : Boolean(body.message?.trim());
    return Response.json({ ok }, { status: ok ? 200 : 400 });
  };
  const body = new FormData();
  // A browser posts every input, the empty ones as "".
  const blank = { firstName: "", lastName: "", email: "", phone: "", message: "", "bot-field": "" };
  for (const [name, value] of Object.entries({ ...blank, ...fields })) body.set(name, value);
  const url = new URL("https://espada.test/contact?utm_source=x");
  const action = createIngestAction(
    contactActionOptions({
      getConfig: () => ({ ...config, token: "t" }),
      replyCopy: async () => replyCopy,
    }),
  );
  const result = await action({
    request: new Request(url, { method: "POST", body }),
    url,
    fetch,
    getClientAddress: () => "127.0.0.1",
  } as unknown as Event);
  return { result: result as { success?: true; data?: { error: string } }, sent };
}

test("a name and a phone number are enough", async () => {
  const { result, sent } = await submit({
    firstName: "Ana",
    lastName: "Ruiz",
    phone: "210 555 0100",
  });
  expect(result).toEqual({ success: true });
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({
    formType: "contact",
    name: "Ana Ruiz",
    phone: "210 555 0100",
    sourceUrl: "https://espada.test/contact?utm_source=x",
    _reply: replyCopy,
  });
  // Central compares messages of 40 characters and up to find copied spam, and
  // this one is the same on every phone-only lead.
  expect(String(sent[0].message).length).toBeLessThan(40);
  // Only the fleet's own probe is marked as a test.
  expect(sent[0]).not.toHaveProperty("testMode");
});

test("what the visitor typed is sent as typed", async () => {
  const typed = { email: "ana@example.com", phone: "210 555 0100", message: "Suite 200?" };
  expect((await submit(typed)).sent[0]).toMatchObject(typed);
  // An email alone needs no message, so none is written for it.
  expect((await submit({ email: "ana@example.com" })).sent[0]).toMatchObject({ message: "" });
});

test("the fleet's form probe stays marked as a test", async () => {
  const { sent } = await submit({ email: "ana@example.com", testMode: "true" });
  expect(sent[0]).toMatchObject({ testMode: true });
});

test("when central refuses the send, the visitor is told what to check", async () => {
  const { result, sent } = await submit({ email: "ana@gmail", phone: "210 555 0100" });
  expect(sent).toHaveLength(1);
  expect(result.data?.error).toMatch(refused);
});

for (const [what, fields] of [
  ["nothing", {}],
  ["only a name", { firstName: "Ana" }],
  ["only spaces", { email: " ", phone: "  ", message: " " }],
] as const) {
  test(`${what} is refused, and the visitor is told what to add`, async () => {
    const { result, sent } = await submit(fields);
    expect(sent).toEqual([]);
    expect(result.success).toBeUndefined();
    expect(result.data?.error).toMatch(refused);
  });
}

test("with the form switched off, the visitor is given the phone number", async () => {
  const { result } = await submit({ email: "ana@example.com" }, { url: "" });
  expect(result.data?.error).toContain("210.905.0500");
  expect(result.data?.error).not.toMatch(/email us/i);
});
