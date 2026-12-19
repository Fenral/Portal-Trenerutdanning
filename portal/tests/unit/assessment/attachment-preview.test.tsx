import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { AttachmentPreview } from "@/features/assessment/assignments/AttachmentPreview";
import { attachmentPreviewKind } from "@/features/assessment/assignments/attachment-preview";

afterEach(cleanup);

function file(mimeType: string, scanStatus = "clean") {
  return {
    id: "asset-1",
    filename: "periodeplan.pdf",
    mimeType,
    byteSize: 2_400_000,
    scanStatus,
  };
}

describe("attachmentPreviewKind", () => {
  it("forhåndsviser PDF, JPEG/PNG og video", () => {
    expect(attachmentPreviewKind(file("application/pdf"))).toBe("pdf");
    expect(attachmentPreviewKind(file("image/jpeg"))).toBe("image");
    expect(attachmentPreviewKind(file("image/png"))).toBe("image");
    expect(attachmentPreviewKind(file("video/mp4"))).toBe("video");
    expect(attachmentPreviewKind(file("video/quicktime"))).toBe("video");
  });

  it("viser aldri SVG, HTML eller Office-filer inline", () => {
    for (const mimeType of [
      "image/svg+xml",
      "text/html",
      "application/xhtml+xml",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "text/vtt",
    ]) {
      expect(attachmentPreviewKind(file(mimeType))).toBeNull();
    }
  });

  it("viser ikke filer som ikke er skannet rene", () => {
    expect(
      attachmentPreviewKind(file("application/pdf", "quarantined")),
    ).toBeNull();
    expect(attachmentPreviewKind(file("image/png", "rejected"))).toBeNull();
  });
});

describe("AttachmentPreview", () => {
  it("rammer inn PDF-en og beholder nedlastingslenken", () => {
    render(<AttachmentPreview attachment={file("application/pdf")} open />);

    expect(screen.getByTitle("Innlevert PDF: periodeplan.pdf")).toHaveAttribute(
      "src",
      "/resources/asset-1",
    );
    expect(
      screen.getByRole("link", { name: "Last ned periodeplan.pdf" }),
    ).toHaveAttribute("href", "/resources/asset-1?download=1");
  });

  it("viser bilde og video med riktige elementer", () => {
    const { container } = render(
      <>
        <AttachmentPreview attachment={file("image/png")} open />
        <AttachmentPreview attachment={file("video/mp4")} open={false} />
      </>,
    );
    expect(
      screen.getByRole("img", { name: "Innlevert bilde: periodeplan.pdf" }),
    ).toBeInTheDocument();
    const video = container.querySelector("video");
    expect(video).toHaveAttribute("controls");
    expect(video).toHaveAttribute("preload", "metadata");
  });

  it("gir bare nedlasting for filer uten forhåndsvisning", () => {
    const { container } = render(
      <AttachmentPreview attachment={file("image/svg+xml")} open />,
    );
    expect(container.querySelector("img, iframe, video")).toBeNull();
    expect(
      screen.getByRole("link", { name: "Last ned periodeplan.pdf" }),
    ).toBeInTheDocument();
  });
});
