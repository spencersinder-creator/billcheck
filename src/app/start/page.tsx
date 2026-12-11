import { StartFlow } from "./StartFlow";

export const metadata = { title: "Upload your bill | BillCheck" };

export default async function StartPage({ searchParams }: { searchParams: Promise<{ sample?: string }> }) {
  const { sample } = await searchParams;
  return <StartFlow showSamples={sample === "1"} />;
}
