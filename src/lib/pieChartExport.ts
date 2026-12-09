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

/** Export full Insights card (donut, % labels, right-side legend) as PNG. */
export async function downloadChartCardAsPng(element: HTMLElement, fileName: string) {
  if (typeof window === "undefined") {
    throw new Error("Chart download is only available in the browser.");
  }
  const width = Math.max(1, Math.round(element.offsetWidth || element.getBoundingClientRect().width));
  const height = Math.max(1, Math.round(element.offsetHeight || element.getBoundingClientRect().height));

  const dataUrl = await toPng(element, {
    cacheBust: true,
    pixelRatio: 2,
    backgroundColor: "#ffffff",
    width,
    height,
    style: {
      transform: "scale(1)",
      transformOrigin: "top left",
    },
  });
  triggerDownload(dataUrl, fileName);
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