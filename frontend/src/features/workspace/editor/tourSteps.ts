/** The editor tour's stops, in order, each pointing at a `data-tour` name in the editor. */
import {
  CircleHelp,
  Columns2,
  Download,
  Ellipsis,
  Files,
  FileText,
  Languages,
  LayoutGrid,
  LayoutTemplate,
  MessageSquare,
  MousePointer2,
  PenLine,
  Plus,
  RectangleVertical,
  ScanText,
  SlidersHorizontal,
  Shapes,
  Sparkles,
  Type,
  Undo2,
  ZoomIn,
} from "lucide-react";
import type { EditorTourStep, TranslationSchema } from "../../../i18n/translations";
import type { TourStep } from "./EditorTour";

/** Set once the tour has been finished or skipped, so it only starts by itself the first time. */
export const TOUR_SEEN_KEY = "sastra_editor_tour";

const STOPS: [EditorTourStep, TourStep["icon"], TourStep["target"]?][] = [
  ["welcome", Sparkles],
  ["document", FileText, "document"],
  ["view", Columns2, "view"],
  ["original", ScanText, "original"],
  ["tools", MousePointer2, "tools"],
  ["insert", Plus, "insert"],
  ["templates", LayoutGrid, "templates"],
  ["elements", Shapes, "elements"],
  ["freeLayout", LayoutTemplate, "free-layout"],
  ["undo", Undo2, "undo"],
  ["format", Type, "format"],
  ["ai", Languages, "ai"],
  ["page", PenLine, "page"],
  // The open panel, or the button that opens it.
  ["panel", SlidersHorizontal, ["panel", "panel-toggle"]],
  ["paper", RectangleVertical, "paper"],
  ["export", Download, "export"],
  ["askAi", MessageSquare, "ask-ai"],
  ["more", Ellipsis, "more"],
  ["pages", Files, "pages"],
  ["zoom", ZoomIn, "zoom"],
  ["help", CircleHelp, "help"],
];

export function editorTourSteps(t: TranslationSchema["files"]): TourStep[] {
  return STOPS.map(([id, icon, target]) => ({ id, icon, target, ...t.tour.steps[id] }));
}
