export interface Page {
  path: string;
  width: number;
  height: number;
}

export interface Chapter {
  slug: string;
  pages: Page[];
}

export interface Series {
  slug: string;
  title: string;
  description: string;
  status: string;
  cover: string | null;
  chapters: Chapter[];
}

export interface Manifest {
  generatedAt: string;
  series: Series[];
}
