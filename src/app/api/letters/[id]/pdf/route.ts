import { getUserStore } from "@/lib/session";
import { letterPdf } from "@/lib/service";
import { fail, noSession } from "@/lib/http";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const store = await getUserStore();
    if (!store) return noSession();
    const { letter, pdf } = await letterPdf(store, (await params).id);
    return new Response(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="billcheck-${letter.type.replace(/_/g, "-")}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return fail(err, "letter.pdf_failed");
  }
}
