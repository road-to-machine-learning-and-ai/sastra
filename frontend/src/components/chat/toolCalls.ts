import { BookOpen, Calculator, Database, Globe, Search, Wrench } from "lucide-react";

export function getToolIcon(name: string) {
  if (name.includes("fetch") || name.includes("url")) return Globe;
  if (name.includes("directory")) return BookOpen;
  if (name.includes("calc")) return Calculator;
  if (name.includes("rag") || name.includes("doc")) return Database;
  if (name.includes("search")) return Search;
  return Wrench;
}

export function formatToolName(name: string) {
  return name
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
