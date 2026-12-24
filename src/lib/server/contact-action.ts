import type { CreateIngestActionOptions } from "@reddoorla/maintenance/forms";

type BuildPayload = CreateIngestActionOptions["buildPayload"];

/** The number in the page's own footer; this site publishes no email address. */
const PHONE = "210.905.0500";

/**
 * Everything the contact form's action does apart from reading the env and
 * Prismic, which `contact/+page.server.ts` passes in. It is here so
 * `tests/contact-form.spec.ts` can run it: `$app/env/private` does not resolve
 * outside Vite.
 */
export function contactActionOptions({
  getConfig,
  replyCopy,
}: {
  getConfig: CreateIngestActionOptions["getConfig"];
  replyCopy: (event: Parameters<BuildPayload>[1]) => Promise<unknown>;
}): CreateIngestActionOptions {
  return {
    formType: "contact",
    getConfig,
    unavailableMessage: `This form is temporarily unavailable. Please call us at ${PHONE}.`,
    // The one message for every failed send: a form with too little in it, an
    // address the ingest refuses, and an outage.
    errorMessage: `We couldn't send your message. Please check that you've left a complete email address or phone number, or call us at ${PHONE}.`,
    buildPayload: async (form, event) => {
      const field = (name: string) => form.get(name)?.toString().trim() ?? "";
      const email = field("email");
      const phone = field("phone");
      let message = field("message");

      if (!email && !message) {
        // createIngestAction answers a throw here with errorMessage.
        if (!phone) throw new Error("no email, phone or message");
        // Central ingest refuses a submission with no email and no message,
        // so a phone-only lead carries this line. Keep it short: from 40
        // characters up, ingest compares messages to find copied spam.
        message = "No message left. Please call.";
      }

      return {
        name: [field("firstName"), field("lastName")].filter(Boolean).join(" "),
        email,
        phone,
        message,
        // Full URL incl. query string so UTM/campaign params (?utm_source=…) are captured.
        sourceUrl: event.url.href,
        // Synthetic end-to-end probe marker (the fleet `form-e2e` audit). Forwarded
        // ONLY when the submitted form carries testMode=true — a real visitor never
        // sets it. Rides through as an extraField (no schema change); central ingest
        // recognizes it and routes the submission away from every real sink.
        testMode: field("testMode") === "true" || undefined,
        // Confirmation-email copy the client wrote in Prismic, resolved
        // server-side. Undefined until they fill the `form replies` document —
        // the shared package then sends its own per-form-type default, so the
        // site keeps replying exactly as it does today until copy exists.
        _reply: await replyCopy(event),
      };
    },
  };
}
