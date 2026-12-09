import type { Metadata } from "next";
import { BodyWeightView } from "./body-weight-view";

export const metadata: Metadata = { title: "Body weight" };

export default function BodyWeightPage() {
  return <BodyWeightView />;
}
