import type { Analysis, Flag } from "../analysis/schema";
import type { Intake, LetterType } from "../types";
import { appealWindowDays } from "../deadlines";

export interface LetterDraft {
  type: LetterType;
  subject: string;
  body: string;
  checklist: string[];
  sendTo: { name: string; address: string | null; how: string };
}

const money = (n: number | null | undefined) => (n == null ? "" : `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const or = (v: string | null | undefined, fallback: string) => (v && v.trim() ? v.trim() : fallback);

function header(a: Analysis, to: string, toAddress: string | null): string {
  const x = a.extraction;
  const today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  return [
    "[Your full name]",
    "[Your street address]",
    "[City, State ZIP]",
    "[Phone] | [Email]",
    "",
    today,
    "",
    to,
    ...(toAddress ? toAddress.split(/,\s*|\n/) : ["[Address]"]),
    "",
    `Patient name: [Patient name]`,
    `Account number: ${or(x.accountNumber, "[Account number]")}`,
    ...(x.claimNumber ? [`Claim number: ${x.claimNumber}`] : []),
    `Date(s) of service: ${or(x.dateOfService, "[Date of service]")}`,
    "",
  ].join("\n");
}

function flagLine(f: Flag, a: Analysis): string {
  const items = f.lineItemIndexes
    .map((i) => a.extraction.lineItems[i])
    .filter(Boolean)
    .map((li) => `${li.description}${li.code ? ` (code ${li.code})` : ""}${li.date ? `, ${li.date}` : ""}, ${money(li.amount)}`);
  const what: Record<string, string> = {
    duplicate_charge: "This charge appears more than once for the same service on the same date",
    upcoding: "The level of service billed appears higher than the care I received",
    unbundling: "These services appear to be billed separately even though they are normally billed together as one panel",
    service_not_received: "I do not believe I received this service",
    balance_billing: "This appears to be a balance bill for out-of-network care that may be protected under the federal No Surprises Act",
    missing_insurance_adjustment: "No insurance payment or contractual adjustment has been applied",
    pricing_outlier: "This charge appears far above typical prices",
    other: f.title,
  };
  return `- ${what[f.type] ?? f.title}${items.length ? `: ${items.join("; ")}` : "."}`;
}

const CLOSING = ["", "Thank you for your help. I look forward to your written response.", "", "Sincerely,", "", "[Your signature]", "[Your printed name]"].join("\n");

export function draftLetter(type: LetterType, a: Analysis, intake: Intake): LetterDraft {
  const x = a.extraction;
  const provider = or(x.providerName, "[Provider name]");
  const insurer = or(x.insurerName, "[Insurance company name]");
  const disputeFlags = a.flags.filter((f) => !["not_itemized", "denial_overturnable"].includes(f.type));

  switch (type) {
    case "itemized_request": {
      const body = [
        header(a, `${provider}\nAttn: Billing Department`, x.providerAddress),
        "Re: Request for an itemized bill",
        "",
        "Dear Billing Department,",
        "",
        `I am writing to request a complete itemized bill for the services listed above. The statement I received shows a balance of ${or(money(x.totals.patientOwes), "[amount]")} but does not list the individual services and charges.`,
        "",
        "Please send an itemized statement that includes, for each charge:",
        "- the date of service",
        "- the CPT, HCPCS or revenue code",
        "- a description of the service or item",
        "- the quantity and the charge",
        "- any payments, insurance adjustments and discounts applied",
        "",
        "I am also requesting these billing records under my right of access to my health information under HIPAA (45 CFR 164.524).",
        "",
        "While I review the itemized bill, please place my account on hold and do not send it to collections or report it to a credit bureau.",
        CLOSING,
      ].join("\n");
      return {
        type,
        subject: "Request for an itemized bill",
        body,
        checklist: ["A copy of the bill you received (keep the original)", "A copy of your insurance card, front and back (if insured)"],
        sendTo: {
          name: `${provider}, Billing Department`,
          address: x.providerAddress,
          how: "Use the billing address printed on your statement. Many billing offices also take requests by phone or through a patient portal; ask for written confirmation.",
        },
      };
    }

    case "dispute": {
      const body = [
        header(a, `${provider}\nAttn: Billing Department`, x.providerAddress),
        "Re: Dispute of charges",
        "",
        "Dear Billing Department,",
        "",
        "I have reviewed my bill and believe it may contain errors. I am asking you to review the following and send me a corrected bill:",
        "",
        ...(disputeFlags.length ? disputeFlags.map((f) => flagLine(f, a)) : ["- [Describe the charge you are questioning]"]),
        "",
        ...(disputeFlags.some((f) => f.type === "balance_billing")
          ? [
              "Under the No Surprises Act, I understand that for this kind of care I should only be responsible for my in-network cost-sharing amount. Please correct the bill accordingly, or provide the signed notice-and-consent form that would allow balance billing.",
              "",
            ]
          : []),
        "Please also send me the medical records that support these charges, if a charge is not corrected.",
        "",
        "While this dispute is open, please place my account on hold and do not send it to collections or report it to a credit bureau.",
        CLOSING,
      ].join("\n");
      return {
        type,
        subject: "Billing dispute",
        body,
        checklist: [
          "A copy of the itemized bill with the questioned charges circled",
          "Your Explanation of Benefits (EOB) from your insurance, if you have one",
          "Any notes from calls with the billing office (date, name, what was said)",
        ],
        sendTo: {
          name: `${provider}, Billing Department`,
          address: x.providerAddress,
          how: "Send by certified mail or through the patient portal so you have proof of the date. Keep a copy.",
        },
      };
    }

    case "appeal": {
      const days = appealWindowDays(intake.insuranceType);
      const medicare = intake.insuranceType === "medicare";
      const reason = x.denial ? `${x.denial.reason}` : "[Denial reason from your letter]";
      const body = [
        header(a, `${insurer}\nAttn: Appeals Department`, x.insurerAddress),
        medicare ? "Re: Request for Redetermination" : "Re: Request for internal appeal",
        "",
        "To the Appeals Department:",
        "",
        `I am writing to appeal the denial of coverage for the services listed above${x.denial?.deniedAmount ? `, totaling ${money(x.denial.deniedAmount)}` : ""}. The stated reason for denial was: "${reason}".`,
        "",
        "I believe this service should be covered because:",
        x.denial?.category === "prior_authorization"
          ? "- [Explain: authorization was requested / it was an urgent situation / the provider was responsible for obtaining it]"
          : x.denial?.category === "medical_necessity"
            ? "- My doctor ordered this service because it was medically necessary for my condition. A letter of medical necessity from my doctor is enclosed."
            : "- [Explain in your own words why the service should be covered]",
        "- [Add any other facts: symptoms, treatments tried first, your doctor's reasoning]",
        "",
        ...(medicare
          ? []
          : [
              "Please also send me, free of charge, copies of all documents relevant to this claim, including the specific plan language and any clinical criteria used to make this decision.",
              "",
            ]),
        "Please review this decision and approve coverage. If you uphold the denial, please explain the specific reasons in writing and tell me about my next level of appeal, including an external review.",
        CLOSING,
      ].join("\n");
      return {
        type,
        subject: medicare ? "Medicare redetermination request" : "Insurance appeal",
        body,
        checklist: [
          "A copy of the denial letter or Explanation of Benefits",
          "A letter of medical necessity from your doctor (ask their office; this is the most helpful thing you can include)",
          "Relevant medical records or test results",
          ...(medicare ? ["Medicare form CMS-20027 (Redetermination Request Form), or make sure this letter includes all the same information"] : []),
          "A copy of your insurance card",
        ],
        sendTo: {
          name: `${insurer}, Appeals Department`,
          address: x.insurerAddress,
          how: `Send to the appeals address printed on your denial letter${days ? `, ideally well before the ${days}-day deadline` : ""}. Use certified mail or the insurer's online portal and keep proof of the date.`,
        },
      };
    }

    case "financial_assistance": {
      const body = [
        header(a, `${provider}\nAttn: Financial Assistance / Patient Financial Services`, x.providerAddress),
        "Re: Application for financial assistance",
        "",
        "Dear Financial Assistance Office,",
        "",
        `I am requesting financial assistance (charity care) for my balance of ${or(money(x.totals.patientOwes), "[amount]")}. Paying this amount would be a serious hardship for my household.`,
        "",
        "Please send me your financial assistance policy, a plain-language summary, and the application form, and let me know what documents you need. If your organization is a nonprofit hospital, I understand you are required to have a written financial assistance policy.",
        "",
        "My household information:",
        "- Household size: [number of people]",
        "- Approximate yearly household income: [$ amount]",
        "- [Any other hardship: job loss, other medical bills, etc.]",
        "",
        "While my application is being reviewed, please place my account on hold and do not send it to collections. If I do not qualify for full assistance, please let me know about discounts or an interest-free payment plan.",
        CLOSING,
      ].join("\n");
      return {
        type,
        subject: "Financial assistance request",
        body,
        checklist: [
          "Proof of income (recent pay stubs, tax return, or benefits letter)",
          "A copy of the bill",
          "The hospital's financial assistance application form, if they have one (ask, or check their website)",
        ],
        sendTo: {
          name: `${provider}, Financial Assistance Office`,
          address: x.providerAddress,
          how: "Call the billing number on your statement and ask where to send financial assistance applications. Many hospitals post the form on their website.",
        },
      };
    }
  }
}
