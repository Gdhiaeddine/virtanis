declare module 'pdfkit' {
  class PDFDocument extends Stream {
    constructor(options?: PDFDocumentOptions);
    fontSize(size: number): PDFDocument;
    font(font: string): PDFDocument;
    fillColor(color: string): PDFDocument;
    text(text: string, x?: number, y?: number, options?: any): PDFDocument;
    moveTo(x: number, y: number): PDFDocument;
    lineTo(x: number, y: number): PDFDocument;
    stroke(): PDFDocument;
    strokeColor(color: string): PDFDocument;
    rect(x: number, y: number, w: number, h: number): PDFDocument;
    end(): void;
    on(event: string, listener: (...args: any[]) => void): PDFDocument;
    readonly page: { height: number; width: number };
  }

  namespace PDFDocument {
    interface PDFDocumentOptions {
      size?: string;
      margin?: number;
      info?: {
        Title?: string;
        Author?: string;
        Subject?: string;
        CreationDate?: Date;
      };
    }
  }

  export = PDFDocument;
}
