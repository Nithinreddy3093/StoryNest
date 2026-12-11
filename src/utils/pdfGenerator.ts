import { jsPDF } from 'jspdf';
import { Story } from '../types';

/**
 * Builds a styled, multi-page StoryNest Reader edition PDF document from a Story entity.
 */
export const createStoryPdfDocument = (story: Story): jsPDF => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 52;
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - 62;
  const lineHeight = 18.5;

  // Title Page Background
  doc.setFillColor(7, 11, 20); // StoryNest dark navy
  doc.rect(0, 0, pageWidth, pageHeight, 'F');

  // Decorative border
  doc.setDrawColor(245, 158, 11); // Gold accent
  doc.setLineWidth(1.5);
  doc.rect(margin - 16, margin - 16, contentWidth + 32, pageHeight - (margin - 16) * 2);

  // Logo / Header
  doc.setTextColor(245, 158, 11);
  doc.setFontSize(12);
  doc.setFont('times', 'bold');
  doc.text('STORYNEST  —  STORIES THAT STAY WITH YOU', pageWidth / 2, 116, { align: 'center' });

  // Story Title
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(26);
  doc.setFont('times', 'bold');
  const splitTitle = doc.splitTextToSize(story.title || 'Untitled Story', contentWidth - 28);
  doc.text(splitTitle, pageWidth / 2, 210, { align: 'center' });

  const afterTitleY = 210 + splitTitle.length * 32 + 16;

  // Author
  doc.setTextColor(245, 158, 11);
  doc.setFontSize(15);
  doc.setFont('times', 'italic');
  doc.text(`By ${story.author || 'StoryNest Author'}`, pageWidth / 2, afterTitleY, { align: 'center' });

  // Genre and Info Line
  doc.setTextColor(203, 213, 225);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  const genreText = `${story.genre || 'Fiction'}${story.secondaryGenre ? ` · ${story.secondaryGenre}` : ''}  |  ${story.language || 'English'}`;
  doc.text(genreText, pageWidth / 2, afterTitleY + 42, { align: 'center' });

  // Description / Blurb
  if (story.description) {
    doc.setTextColor(148, 163, 184);
    doc.setFontSize(11.5);
    doc.setFont('times', 'italic');
    const splitDesc = doc.splitTextToSize(`"${story.description}"`, contentWidth - 44);
    doc.text(splitDesc, pageWidth / 2, afterTitleY + 86, { align: 'center', lineHeightFactor: 1.45 });
  }

  // Footer on cover
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text('Published on StoryNest · Reader Edition', pageWidth / 2, pageHeight - 62, { align: 'center' });

  // Prepare chapters / content to render
  const chapters = Array.isArray(story.chapters) && story.chapters.length > 0
    ? story.chapters
    : story.extractedText
      ? [{
          id: 'chap-extracted',
          chapterNumber: 1,
          chapterTitle: 'Complete Story',
          content: story.extractedText,
          readTime: '5 min read',
        }]
      : [{
          id: 'chap-default',
          chapterNumber: 1,
          chapterTitle: story.title || 'Story Overview',
          content: story.description || 'Welcome to StoryNest. Enjoy reading this edition.',
          readTime: '2 min read',
        }];

  let globalPageIndex = 1;

  const paintPaperPage = (runningHeader?: string) => {
    doc.setFillColor(252, 250, 246);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');

    if (runningHeader) {
      doc.setTextColor(148, 163, 184);
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'normal');
      doc.text(runningHeader, pageWidth / 2, 38, { align: 'center' });
    }
  };

  const paintFooter = (pageNum: number) => {
    doc.setTextColor(148, 163, 184);
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.text(`${story.title || 'StoryNest'} · Page ${pageNum}`, pageWidth / 2, pageHeight - 28, { align: 'center' });
  };

  // Render each chapter with strict line-by-line page breaking
  chapters.forEach((chapter) => {
    globalPageIndex++;
    doc.addPage('a4', 'portrait');
    paintPaperPage();

    const chapterTitleText = chapter.chapterTitle || `Chapter ${chapter.chapterNumber || 1}`;
    const runningHeader = `${story.title || 'StoryNest'} · ${chapterTitleText}`;

    // Chapter Header
    doc.setTextColor(180, 83, 9);
    doc.setFontSize(10.5);
    doc.setFont('helvetica', 'bold');
    doc.text(`CHAPTER ${chapter.chapterNumber || 1}`, pageWidth / 2, 62, { align: 'center' });

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(20);
    doc.setFont('times', 'bold');
    const wrappedChapTitle = doc.splitTextToSize(chapterTitleText, contentWidth - 20);
    doc.text(wrappedChapTitle, pageWidth / 2, 90, { align: 'center' });

    const dividerY = 90 + wrappedChapTitle.length * 24 + 4;
    doc.setDrawColor(217, 119, 6);
    doc.setLineWidth(1);
    doc.line(pageWidth / 2 - 32, dividerY, pageWidth / 2 + 32, dividerY);

    let yPos = dividerY + 32;

    const setBodyFont = () => {
      doc.setTextColor(38, 48, 66);
      doc.setFontSize(12);
      doc.setFont('times', 'normal');
    };
    setBodyFont();

    const contentStr = (chapter.content || '').replace(/\r\n/g, '\n');
    const paragraphs = contentStr.split(/\n{2,}/);

    paragraphs.forEach((p) => {
      const cleanPara = p.trim();
      if (!cleanPara) return;

      const splitLines: string[] = doc.splitTextToSize(cleanPara, contentWidth);
      splitLines.forEach((line) => {
        if (yPos > bottomLimit) {
          paintFooter(globalPageIndex);
          globalPageIndex++;
          doc.addPage('a4', 'portrait');
          paintPaperPage(runningHeader);
          yPos = 68;
          setBodyFont();
        }
        doc.text(line, margin, yPos);
        yPos += lineHeight;
      });

      yPos += 10;
    });

    paintFooter(globalPageIndex);
  });

  return doc;
};

/**
 * Returns a binary ArrayBuffer of the generated PDF.
 */
export const generateStoryPdfArrayBuffer = (story: Story): ArrayBuffer => {
  const doc = createStoryPdfDocument(story);
  return doc.output('arraybuffer');
};

/**
 * Returns a Uint8Array of the generated PDF suitable for PDF.js getDocument({ data }).
 */
export const generateStoryPdfUint8Array = (story: Story): Uint8Array => {
  const buffer = generateStoryPdfArrayBuffer(story);
  return new Uint8Array(buffer);
};

/**
 * Triggers a browser download of the story PDF.
 */
export const generateStoryPdf = (story: Story): void => {
  const doc = createStoryPdfDocument(story);
  const sanitizedTitle = (story.title || 'story').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`${sanitizedTitle}_StoryNest.pdf`);
};

