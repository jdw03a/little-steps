import { useEffect } from "react";

export type SubjectName = "Math" | "Reading" | "Logic";
export type ParentTab = "map" | "scores" | "progress" | "scenes" | "settings";

export type ChildPlace = { subject: SubjectName; focusId: string };
export type ParentPlace = { tab: ParentTab; subject: SubjectName; focusId: string };

let childFocus: ChildPlace | null = null;
let parentFocus: ParentPlace | null = null;

export function rememberChild(subject: SubjectName, focusId: string) {
  childFocus = { subject, focusId };
}

export function childPlace(): ChildPlace | null {
  return childFocus;
}

export function rememberParent(place: ParentPlace) {
  parentFocus = place;
}

export function parentPlace(): ParentPlace | null {
  return parentFocus;
}

function placeSelector(focusId: string): string {
  const escaped = typeof CSS !== "undefined" && CSS.escape ? CSS.escape(focusId) : focusId.replace(/"/g, '\\"');
  return `[data-place="${escaped}"]`;
}

/** Scroll the control the child or grown-up just left back into the middle of the list. */
export function scrollToPlace(focusId: string) {
  const node = document.querySelector(placeSelector(focusId));
  if (!(node instanceof HTMLElement)) return false;
  node.scrollIntoView({ block: "center", behavior: "auto" });
  node.classList.add("place-flash");
  window.setTimeout(() => node.classList.remove("place-flash"), 1700);
  return true;
}

export function useRestorePlace(focusId?: string) {
  useEffect(() => {
    if (!focusId) return;
    scrollToPlace(focusId);
  }, [focusId]);
}
