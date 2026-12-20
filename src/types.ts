export type SourceKind = 'word_textbook' | 'ppt';

export type DiagramType = string;

export interface Chapter {
  id: string;
  num: number;
  title: string;
  syllabusScope: string;
  pptSource: string;
  recommendedExercises: string;
  summary: string;
}

export interface TextbookLocator {
  corpusId: string;
  sourceKind: SourceKind;
  docFile: string;
  paraIndex: number;
  chapter: string;
  section: string;
  subHeading: string;
  page: string;
  searchPrefix: string;
}

export interface VerbatimCitation extends TextbookLocator {
  fullText: string;
  quote: string;
}

export interface CardAnchor extends TextbookLocator {
  fullText: string;
  highlight: string;
  marginNote: string;
}

export interface KnowledgeCard {
  id: string;
  chapterId: string;
  syllabusTag: string;
  title: string;
  pptPriority: {
    source: string;
    points: string[];
    diffNote: string;
  };
  anchors: CardAnchor[];
  linkedProblems: string[];
  diagramType?: DiagramType;
}

export interface ProblemTrigger {
  stemClause: string;
  knowledgePoint: string;
  why: string;
  locator: TextbookLocator;
}

export interface McqOption {
  label: string;
  optionText: string;
  isCorrect: boolean;
  kind: 'textbook' | 'derivation' | 'ppt_priority';
  derivedFromDefinition?: string;
  citations: VerbatimCitation[];
  teacherWalkthrough: string;
  marginNote: string;
  examReadyVerdict: string;
}

export interface WalkthroughStep {
  kind: 'textbook' | 'derivation' | 'ppt_priority';
  derivedFromDefinition?: string;
  title: string;
  citations: VerbatimCitation[];
  teacherWalkthrough: string;
  marginNote: string;
}

export interface AnnotationBundleItem {
  id: string;
  sourceTag: string;
  locationLabel: string;
  corpusId: string | null;
  searchPrefix: string | null;
  note: string;
}

export interface TextbookRefLink {
  bookTitle: string;
  topic: string;
  pdfUrl: string;
  docFile: string;
  pageNum: number;
  endPageNum?: number;
  totalPages: number;
}

export interface Problem {
  id: string;
  chapterId: string;
  sourceBadge: string;
  type: 'mcq' | 'short_answer' | 'calculation' | 'comprehensive';
  typeLabel: string;
  pptRef: string;
  diagramType?: DiagramType;
  title: string;
  stem: string;
  correctOption?: string;
  triggers: ProblemTrigger[];
  options?: McqOption[];
  steps: WalkthroughStep[];
  annotationBundle: AnnotationBundleItem[];
  examReadyAnswer: string;
  textbookRefs?: TextbookRefLink[];
  closingRecap: {
    oneSentenceCore: string;
    keyConditions: string;
    whyTriggered: string;
  };
}

export interface StudyData {
  meta: {
    courseTitle: string;
    textbookVersion: string;
    examFormat: { name: string; detail: string }[];
    verifiedQuotesCount: number;
    wordParagraphsIndexed: number;
    pptSlidesIndexed: number;
  };
  chapters: Chapter[];
  knowledgeCards: KnowledgeCard[];
  problems: Problem[];
}

export interface CorpusRecord {
  id: string;
  sourceKind: SourceKind;
  docFile: string;
  paraIndex: number;
  chapter: string;
  section: string;
  subHeading: string;
  page: string;
  searchPrefix: string;
  text: string;
}

export interface ProblemAttemptRecord {
  ts: number;
  selected?: string;
  isCorrect?: boolean;
  selfRating?: 'mastered' | 'fuzzy' | 'missed';
  draft?: string;
}

export interface UserAnnotationState {
  checkedIds: Record<string, boolean>;
  customNotes: Record<string, string>;
  solvedProblems: Record<string, boolean>;
  problemDrafts: Record<string, string>;
  problemMcqPicks: Record<string, string>;
  problemRatings: Record<string, 'mastered' | 'fuzzy' | 'missed'>;
  problemAttempts: Record<string, ProblemAttemptRecord[]>;
}

export type MockQuestionType = '单选题' | '多选题' | '判断题' | '填空题' | '问答题';

export interface MockQuestionAnchor {
  corpusId: string;
  sourceKind: SourceKind;
  chapter: string;
  section: string;
  page: string;
  searchPrefix: string;
}

export interface MockQuestionPptAnchor {
  pptId: string;
  docFile: string;
  slideNum: number;
  chapter: string;
  title: string;
  materialUrl: string;
}

export interface MockQuestionOption {
  key: string;
  text: string;
}

export interface MockQuestionErrata {
  tag: string;
  note: string;
  severity: 'warn' | 'info';
}

export interface MockQuestionSourcePdf {
  pdfUrl: string;
  pageNum: number;
  totalPages: number;
  docFile: string;
}

export interface MockQuestion {
  id: string;
  paperId: number;
  num: number;
  type: MockQuestionType;
  score: string;
  stemMarkdown: string;
  options: MockQuestionOption[];
  answerMarkdown: string;
  answerKeys?: string[];
  errata?: MockQuestionErrata;
  hasMermaid: boolean;
  hasDiagram: boolean;
  hasTable: boolean;
  hasMath: boolean;
  dedupeKey: string;
  chapterId: string;
  searchKeyword: string;
  anchors: MockQuestionAnchor[];
  pptAnchors?: MockQuestionPptAnchor[];
  relatedProblemId?: string;
  diagramType?: DiagramType;
  sourceLabel?: string;
  sourcePdf?: MockQuestionSourcePdf | null;
  textbookRefs?: TextbookRefLink[];
  verbatimFolios?: QuestionVerbatimFolio[];
  crossRefs?: ExerciseCrossRef[];
  isRealExam?: boolean;
  freq: number;
  appearsInPapers: number[];
}

export interface QuestionVerbatimFolio {
  id: string;
  anchorKey?: string;
  bookTitle: string;
  section: string;
  pageLabel: string;
  badgeText?: string;
  excerpt: string;
  highlight: string;
  marginNote: string;
  pdfUrl: string;
  docFile: string;
  pageNum: number;
  endPageNum: number;
  totalPages: number;
  corpusId?: string;
}

export type ContextDrawerTarget =
  | { kind: 'textbook'; corpusId: string; highlight?: string }
  | { kind: 'ppt'; pptId?: string; docFile?: string; slideNum?: number; highlight?: string }
  | {
      kind: 'pdf';
      pdfUrl: string;
      title: string;
      subtitle?: string;
      pageNum: number;
      sectionStartPage?: number;
      endPageNum?: number;
      totalPages?: number;
      downloadUrl?: string;
      downloadName?: string;
      docKey?: string;
      highlight?: string;
    };

export interface MockPaper {
  id: number;
  title: string;
  questionCount: number;
  totalScore: number;
  typeSummary: string;
  diagramCount: number;
  questionIds: string[];
}

export interface MockExamDataset {
  summary: {
    sourceTitle: string;
    hasOfficialAnswers?: boolean;
    answerNotice: string;
    totalPapers: number;
    totalQuestions: number;
    uniqueQuestions: number;
    repeatedUnique: number;
    gradableCount?: number;
    errataCount?: number;
    warnErrataCount?: number;
    diagramQuestions: number;
    mermaidCount: number;
    tableCount: number;
    mathCount: number;
    typeCounts: Record<string, number>;
    chapterCounts: Record<string, number>;
  };
  papers: MockPaper[];
  questions: MockQuestion[];
}

export interface MockAttemptRecord {
  ts: number;
  mode: 'exam' | 'instant';
  round: number;
  selected?: string[];
  isCorrect?: boolean;
  selfRating?: 'mastered' | 'fuzzy' | 'missed';
  confidence?: 'guess' | 'unsure' | 'sure';
  note?: string;
}

export interface MockPaperSubmission {
  id: string;
  paperId: number;
  paperTitle?: string;
  round: number;
  ts: number;
  answeredCount: number;
  totalQuestions: number;
  objectiveCorrect: number;
  objectiveTotal: number;
  subjectiveMastered?: number;
  subjectiveTotal?: number;
  accuracyPct: number;
  wrongQuestionIds: string[];
  answersSnapshot: Record<string, string[]>;
}

export interface MockPracticeState {
  doneKeys: Record<string, boolean>;
  bookmarkedKeys: Record<string, boolean>;
  selectedOptions: Record<string, string[]>;
  submittedKeys: Record<string, boolean>;
  selfNotes: Record<string, string>;
  selfRatings: Record<string, 'mastered' | 'fuzzy' | 'missed'>;
  attemptHistory: Record<string, MockAttemptRecord[]>;
  paperRounds: Record<number, number>;
  paperSubmissions: MockPaperSubmission[];
}

export interface CourseMaterialFile {
  id: string;
  category: string;
  title: string;
  fileName: string;
  urlPath: string;
  ext: string;
  sizeBytes: number;
  sizeLabel: string;
  chapterId: string;
  indexed: boolean;
  note: string;
  previewPdfUrl?: string;
  pages?: number;
  docKey?: string;
}

export interface MaterialsManifest {
  totalFiles: number;
  totalSizeMB: number;
  pptSlidesIndexed: number;
  textbookParagraphsIndexed?: number;
  syllabusLinesIndexed: number;
  notesPagesIndexed?: number;
  deckCounts: Record<string, number>;
  files: CourseMaterialFile[];
}

export interface NotesCorpusRecord {
  id: string;
  docKey: string;
  docLabel: string;
  docFile: string;
  pdfUrl: string;
  pageNum: number;
  totalPages: number;
  chapterId: string;
  chapter: string;
  title: string;
  text: string;
}

export interface PptCorpusRecord {
  id: string;
  sourceKind: 'ppt' | 'syllabus';
  docFile: string;
  origName?: string;
  materialUrl: string;
  pdfUrl?: string;
  slideNum: number;
  chapterId: string;
  chapter: string;
  title: string;
  text: string;
}


export interface PdfClipSlice {
  page: number;
  y0: number;
  y1: number;
  x0?: number;
  x1?: number;
}

export type CrossRefKind =
  | 'eq'
  | 'problem'
  | 'example'
  | 'section'
  | 'theorem'
  | 'table'
  | 'figure'
  | 'question';

export interface ExerciseCrossRef {
  kind: CrossRefKind;
  refText: string;
  label: string;
  page: number;
  pdfPath?: string;
  clips?: PdfClipSlice[];
  excerpt?: string;
  targetExerciseId?: string;
  targetQuestionId?: string;
}

export interface TextbookExercise {
  id: string;
  bookId: string;
  bookTitle: string;
  chapterId: string;
  chapterTitle: string;
  moduleId: string;
  number: string;
  kind: 'problem' | 'exercise' | 'derivation' | 'thinking' | 'quiz' | 'section';
  title: string;
  searchText: string;
  pdfPath: string;
  page: number;
  clips: PdfClipSlice[];
  hasSolution: boolean;
  solutionPdfPath?: string | null;
  solutionPage?: number | null;
  solutionLabel?: string | null;
  solutionClips?: PdfClipSlice[] | null;
  crossRefs?: ExerciseCrossRef[];
}

export interface TextbookBookMeta {
  id: string;
  title: string;
  shortTitle: string;
  author: string;
  pdfPath: string;
  totalPages: number;
  exerciseCount: number;
  solutionCount: number;
  moduleIds: string[];
  chapters: Array<{ id: string; title: string; count: number }>;
}

export interface TextbookExerciseDataset {
  version: string;
  generatedAt: string;
  totalExercises: number;
  totalWithSolutions: number;
  books: TextbookBookMeta[];
  exercises: TextbookExercise[];
}

export interface CoreMethodTextbookRef {
  id: string;
  bookTitle: string;
  section: string;
  pdfUrl: string;
  docFile: string;
  pageNum: number;
  endPageNum?: number;
  totalPages: number;
  highlightNote: string;
  previewClips: PdfClipSlice[];
}

export interface CoreMethodExercise {
  id: string;
  bookId: string;
  bookTitle: string;
  chapterTitle: string;
  number: string;
  title: string;
  reason: string;
  pdfPath: string;
  page: number;
  totalPages: number;
  clips: PdfClipSlice[];
  hasSolution: boolean;
  solutionPdfPath?: string | null;
  solutionPage?: number | null;
  solutionTotalPages?: number;
  solutionLabel?: string | null;
  solutionClips?: PdfClipSlice[] | null;
}

export interface CoreMethodItem {
  id: string;
  code: string;
  shortTitle: string;
  sidebarHint: string;
  title: string;
  badge: string;
  tone: 'accent' | 'success' | 'warn' | 'info';
  summary: string;
  derivationMarkdown: string;
  textbookRefs: CoreMethodTextbookRef[];
  exercises: CoreMethodExercise[];
}

export interface CoreMethodsDataset {
  version: string;
  siteId: string;
  title: string;
  subtitle: string;
  sidebarTitle: string;
  sidebarSubtitle: string;
  anchorPaperId: number | null;
  anchorQuestionIndex: number | null;
  anchorQuestionId: string | null;
  anchorQuestionLabel: string;
  selectionMatrix: {
    title: string;
    headers: string[];
    rows: string[][];
  };
  methods: CoreMethodItem[];
}

export interface CramCategory {
  id: string;
  label: string;
  description?: string;
}

export interface CramItem {
  id: string;
  categoryId: string;
  chapterId: string;
  tier: 'S' | 'A';
  title: string;
  prompt: string;
  answerMarkdown: string;
  pitfall?: string;
  tags?: string[];
  cardId?: string;
  textbookRef?: TextbookRefLink;
}

export interface CramBankDataset {
  version: string;
  siteId: string;
  title: string;
  subtitle: string;
  categories: CramCategory[];
  items: CramItem[];
}

export interface TopicWeightGroup {
  id: string;
  label: string;
  weightLabel: string;
}

export interface ClozeBlock {
  id: string;
  badge: string;
  title: string;
  lines: string[];
  takeaway?: string;
}

export interface ClozeTopic {
  id: string;
  weightGroupId: string;
  weightBadge: string;
  isCore?: boolean;
  title: string;
  summary: string;
  relatedProblemId?: string;
  relatedCardId?: string;
  textbookRef?: TextbookRefLink;
  blocks: ClozeBlock[];
}

export interface TopicClozeDataset {
  version: string;
  siteId: string;
  title: string;
  subtitle: string;
  coreFocusLabel: string;
  weightGroups: TopicWeightGroup[];
  topics: ClozeTopic[];
}
