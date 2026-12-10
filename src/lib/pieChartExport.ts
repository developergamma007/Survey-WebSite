import { toPng } from "html-to-image";

function triggerDownload(dataUrl: string, fileName: string) {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = fileName.endsWith(".png") ? fileName : `${fileName}.png`;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export type ChartCardPngCapture = {
  dataUrl: string;
  layoutWidth: number;
  layoutHeight: number;
};

/** Rasterize full Insights card (donut, % labels, legend) to a PNG data URL. */
export async function captureChartCardAsPng(element: HTMLElement): Promise<ChartCardPngCapture> {
  if (typeof window === "undefined") {
    throw new Error("Chart download is only available in the browser.");
  }
  const layoutWidth = Math.max(1, Math.round(element.offsetWidth || element.getBoundingClientRect().width));
  const layoutHeight = Math.max(1, Math.round(element.offsetHeight || element.getBoundingClientRect().height));

  const dataUrl = await toPng(element, {
    cacheBust: true,
    pixelRatio: 2,
    backgroundColor: "#ffffff",
    width: layoutWidth,
    height: layoutHeight,
    style: {
      transform: "scale(1)",
      transformOrigin: "top left",
    },
  });
  return { dataUrl, layoutWidth, layoutHeight };
}

/** Export full Insights card (donut, % labels, right-side legend) as PNG. */
export async function downloadChartCardAsPng(element: HTMLElement, fileName: string) {
  const { dataUrl } = await captureChartCardAsPng(element);
  triggerDownload(dataUrl, fileName);
}

export type ChartCardPdfItem = {
  element: HTMLElement;
  title?: string;
};

/** Export multiple Insights pie cards into a single PDF (one chart per page). */
export async function downloadChartCardsAsPdf(items: ChartCardPdfItem[], fileName: string) {
  if (typeof window === "undefined") {
    throw new Error("Chart download is only available in the browser.");
  }
  if (items.length === 0) {
    throw new Error("No charts to export.");
  }

  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 40;
  const titleLineHeight = 18;

  for (let index = 0; index < items.length; index += 1) {
    if (index > 0) {
      pdf.addPage();
    }
    const { element, title } = items[index]!;
    const { dataUrl, layoutWidth, layoutHeight } = await captureChartCardAsPng(element);

    let top = margin;
    if (title?.trim()) {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(12);
      pdf.setTextColor(15, 23, 42);
      pdf.text(title.trim(), margin, top + 12);
      top += titleLineHeight;
    }

    const availW = pageWidth - margin * 2;
    const availH = pageHeight - top - margin;
    const scale = Math.min(availW / layoutWidth, availH / layoutHeight);
    const imgW = layoutWidth * scale;
    const imgH = layoutHeight * scale;
    const x = margin + (availW - imgW) / 2;
    const y = top + (availH - imgH) / 2;

    pdf.addImage(dataUrl, "PNG", x, y, imgW, imgH);
  }

  const safeName = fileName.endsWith(".pdf") ? fileName : `${fileName}.pdf`;
  pdf.save(safeName);
}

/** Legacy: SVG-only export (pie without HTML legend). */
export async function downloadSvgChartAsPng(svg: SVGElement, fileName: string) {
  const clone = svg.cloneNode(true) as SVGElement;
  const bbox = svg.getBoundingClientRect();
  const width = Math.max(1, Math.round(bbox.width || 480));
  const height = Math.max(1, Math.round(bbox.height || 320));
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  if (!clone.getAttribute("xmlns")) {
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  }
  const svgText = new XMLSerializer().serializeToString(clone);
  const blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("Could not render chart"));
    image.src = url;
  });
  const canvas = document.createElement("canvas");
  canvas.width = width * 2;
  canvas.height = height * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    URL.revokeObjectURL(url);
    throw new Error("Canvas not supported");
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(2, 2);
  ctx.drawImage(image, 0, 0, width, height);
  URL.revokeObjectURL(url);
  triggerDownload(canvas.toDataURL("image/png"), fileName);
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function safeExportFileName(raw: string): string {
  return raw.replace(/[^\w.-]+/g, "_").replace(/_+/g, "_").slice(0, 96);
}