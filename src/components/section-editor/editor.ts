export type Format = "paragraph" | "title" | "heading" | "h3" | "h4" | "quote" | "code_block";
export type Action =
  | Format
  | "undo"
  | "redo"
  | "strong"
  | "em"
  | "underline"
  | "strike"
  | "bullet_list"
  | "ordered_list"
  | "removePhoto"
  | "table"
  | "divider";
export type Photo = { src: string; alt: string; caption: string };
export type Toolbar = {
  active: string[];
  format?: string;
  link?: string;
  photo?: Photo;
  photoCount?: number;
  undo: boolean;
  redo: boolean;
};
export type Canvas = {
  html(): string | null;
  run(action: Action): void;
  targetDrop(event: DragEvent): void;
  setPhoto(photo: Partial<Photo>, insert?: boolean): void;
  setLink?(href: string): void;
  destroy(): void;
};
export type Options = {
  doc: Document;
  section: HTMLElement;
  imageIndex?: number;
  update: (toolbar: Toolbar, changed: boolean) => void;
};

export function validUrl(value: string, media = false) {
  if (media && /^data:(image|video|audio)\//i.test(value)) return true;
  try {
    const url = new URL(value, document.baseURI);
    return (
      !!value.trim() &&
      (["https:", "http:"].includes(url.protocol) ||
        (!media && ["mailto:", "tel:"].includes(url.protocol)))
    );
  } catch {
    return false;
  }
}
