import { Kiosk } from "./Kiosk";

export const metadata = { title: "Room display", robots: { index: false } };

export default async function DisplayPage({ params }: { params: Promise<{ token: string }> }) {
  return <Kiosk token={(await params).token} />;
}
