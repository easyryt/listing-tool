import type { Metadata } from "next";
import ClaimWorkspace from "@/components/claim-shipments/claim-workspace";
import "./shipments.css";

export const metadata: Metadata = { title: "Meesho claims" };
export default function ClaimsPage() { return <ClaimWorkspace />; }
