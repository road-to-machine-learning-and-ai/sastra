/**
 * Sastra AI Complete Internationalization (i18n) Dictionary
 * Supports 4 languages:
 * - km: ភាសាខ្មែរ (Khmer - Sovereign Default)
 * - en: English
 * - fr: Français (French)
 * - zh: 中文 (Simplified Chinese)
 */

export type Locale = "km" | "en" | "fr" | "zh";

/** The places the editor tour stops at, in order. */
export type EditorTourStep =
  | "welcome"
  | "document"
  | "view"
  | "original"
  | "tools"
  | "insert"
  | "templates"
  | "elements"
  | "freeLayout"
  | "undo"
  | "format"
  | "ai"
  | "askAi"
  | "page"
  | "panel"
  | "paper"
  | "export"
  | "more"
  | "pages"
  | "zoom"
  | "help";

export interface TranslationSchema {
  common: {
    appName: string;
    tagline: string;
    wisdomQuote: string;
    wisdomSub: string;
    loading: string;
    save: string;
    cancel: string;
    close: string;
    delete: string;
    clear: string;
    send: string;
    search: string;
    copy: string;
    copied: string;
    share: string;
    download: string;
    guest: string;
    admin: string;
    member: string;
  };
  nav: {
    home: string;
    history: string;
    documents: string;
    news: string;
    settings: string;
    newChat: string;
    startNewChat: string;
    collapseSidebar: string;
    expandSidebar: string;
    suggestedTopics: string;
    noPastConversations: string;
    clearAll: string;
    recent: string;
    conversationsHint: string;
    deleteConversation: string;
    /** Recent-conversation groups and the empty search result. */
    today: string;
    yesterday: string;
    previous7Days: string;
    previous30Days: string;
    noConversationsMatch: string;
    learning: string;
  };
  /** The Learning page: majors, their roadmap as a mind map, and AI lessons. */
  learning: {
    title: string;
    subtitle: string;
    start: string;
    comingSoon: string;
    lessonsCount: string;
    progress: string;
    allMajors: string;
    mapHint: string;
    expandAll: string;
    collapseAll: string;
    fit: string;
    zoomIn: string;
    zoomOut: string;
    openBranch: string;
    closeBranch: string;
    overview: string;
    lessonLoading: string;
    lessonSlow: string;
    resizePanel: string;
    lessonFailed: string;
    retry: string;
    markDone: string;
    doneLabel: string;
    nextTopic: string;
    askPlaceholder: string;
    send: string;
    you: string;
    tutor: string;
    closeLesson: string;
    loadFailed: string;
    lessonFrom: string;
    askSimpler: string;
    askExample: string;
    askQuiz: string;
    askRealWorld: string;
    thinking: string;
    stop: string;
    searchPlaceholder: string;
    clearSearch: string;
    continueBadge: string;
    startBadge: string;
    continueCta: string;
    reviewCta: string;
    upNext: string;
    courseDone: string;
    progressPct: string;
    allCourses: string;
    allPaths: string;
    searchResults: string;
    topicResults: string;
    searching: string;
    noResults: string;
    noCourses: string;
    sortLabel: string;
    sortRecommended: string;
    sortName: string;
    sortProgress: string;
    gridView: string;
    listView: string;
    myLearning: string;
    coursesStarted: string;
    lessonsDone: string;
    lessonsLeft: string;
    overallProgress: string;
    myLearningEmpty: string;
    recommended: string;
    readyNow: string;
    readyHint: string;
    goalTitle: string;
    goalText: string;
    goalEmpty: string;
    goalReached: string;
    setGoal: string;
    changeGoal: string;
    goalPick: string;
    removeGoal: string;
    cancel: string;
    categories: Record<"technology" | "business" | "languages" | "science" | "engineering" | "social" | "health" | "arts" | "agriculture", string>;
  };
  codeLab: {
    title: string;
    backToLesson: string;
    backToLearning: string;
    opening: string;
    notFound: string;
    projectTitle: string;
    saved: string;
    saving: string;
    unsaved: string;
    saveFailed: string;
    run: string;
    runShortcut: string;
    stop: string;
    loadingPython: string;
    running: string;
    finished: string;
    failed: string;
    stopped: string;
    timedOut: string;
    cantRun: string;
    needsInput: string;
    explorer: string;
    newFile: string;
    newFilePlaceholder: string;
    rename: string;
    deleteFile: string;
    confirmDelete: string;
    badName: string;
    nameTaken: string;
    closeTab: string;
    noFileOpen: string;
    output: string;
    input: string;
    preview: string;
    clearOutput: string;
    expandPanel: string;
    shrinkPanel: string;
    inputHelp: string;
    noOutput: string;
    askAboutError: string;
    exercise: string;
    checkAnswer: string;
    checking: string;
    allPassed: string;
    somePassed: string;
    showHint: string;
    showSolution: string;
    hideSolution: string;
    ai: string;
    aiIntro: string;
    aiPlaceholder: string;
    explainError: string;
    send: string;
    thinking: string;
    aiFailed: string;
    projects: string;
    noProjects: string;
    deleteProject: string;
    lnCol: string;
    inBrowser: string;
    closePanel: string;
    openInLab: string;
    practice: string;
    practiceLoading: string;
    practiceNone: string;
    practiceFailed: string;
    openFailed: string;
  };
  topics: {
    angkor: { title: string; sub: string; prompt: string };
    language: { title: string; sub: string; prompt: string };
    history: { title: string; sub: string; prompt: string };
    tech: { title: string; sub: string; prompt: string };
    economy: { title: string; sub: string; prompt: string };
  };
  topbar: {
    directory: string;
    docs: string;
    notifications: string;
    account: string;
    profile: string;
    settingsAndModels: string;
    adminConsole: string;
    signOut: string;
    signIn: string;
    createAccount: string;
    allSystemsNormal: string;
    docsReferenced: string;
  };
  docGen: {
    button: string;
    title: string;
    subtitle: string;
    prompt: string;
    promptPlaceholder: string;
    format: string;
    generate: string;
    generating: string;
    drafting: string;
    download: string;
    again: string;
    close: string;
    error: string;
    examples: string;
    example1: string;
    example2: string;
    viewInFiles: string;
  };
  input: {
    placeholder: string;
    shortcuts: string;
    shortcutsHelp: string;
    attachImages: string;
    voiceInput: string;
    stopListening: string;
    sendMessage: string;
    stopGenerating: string;
    clearInput: string;
    slashTitle: string;
    docsFolders: string;
    docsBack: string;
    docsNoFolders: string;
    docsOpenFiles: string;
    docsEmptyFolder: string;
    docsNotReady: string;
    docsFailed: string;
    docsNoMatch: string;
    summarizeDoc: string;
    askingAbout: string;
    removeDoc: string;
    docsHint: string;
    mentionTitle: string;
    mentionDocuments: string;
    mentionDocumentsHint: string;
    mentionNews: string;
    mentionNewsHint: string;
    mentionLearning: string;
    mentionLearningHint: string;
    mentionLessonReady: string;
    mentionNoDocs: string;
    mentionNoNews: string;
    mentionLimit: string;
    mentionLoadFailed: string;
    mentionKindDoc: string;
    mentionKindNews: string;
    mentionKindLesson: string;
  };
  files: {
    navMyFiles: string;
    title: string;
    subtitle: string;
    newFolder: string;
    folderNamePlaceholder: string;
    create: string;
    rename: string;
    delete: string;
    deleteFolderConfirm: string;
    deleteFileConfirm: string;
    cancel: string;
    noFolders: string;
    emptyFolder: string;
    upload: string;
    dropHere: string;
    acceptedTypes: string;
    uploading: string;
    uploaded: string;
    processing: string;
    processingPages: string;
    ready: string;
    failed: string;
    retry: string;
    open: string;
    pagesCount: string;
    wordsCount: string;
    trainingConsent: string;
    trainingConsentHelp: string;
    trainingConsentFailed: string;
    filesCount: string;
    uploadFailed: string;
    unsupported: string;
    tooBig: string;
    back: string;
    saved: string;
    saving: string;
    unsaved: string;
    saveFailed: string;
    conflict: string;
    reload: string;
    viewOriginal: string;
    viewEdited: string;
    viewSide: string;
    showBoxes: string;
    hideBoxes: string;
    export: string;
    exportDocx: string;
    exportPdf: string;
    exportMd: string;
    exporting: string;
    undo: string;
    redo: string;
    typeTitle: string;
    typeHeading: string;
    typeBody: string;
    typeCaption: string;
    typeList: string;
    bold: string;
    italic: string;
    underline: string;
    textColor: string;
    highlight: string;
    textSection: string;
    paragraphSection: string;
    customColour: string;
    colourNames: { ink: string; grey: string; gold: string; red: string; blue: string; green: string; yellow: string; mint: string; pink: string; sky: string };
    freeLayout: string;
    freeLayoutOn: string;
    freeLayoutOff: string;
    freeHint: string;
    arrange: string;
    posX: string;
    posY: string;
    boxWidth: string;
    boxHeight: string;
    alignToPage: string;
    bringForward: string;
    sendBackward: string;
    duplicate: string;
    freeLayoutTip: string;
    freeLayoutWordNote: string;
    alignPage: { left: string; center: string; right: string; top: string; middle: string; bottom: string };
    templates: string;
    templatesIntro: string;
    newDocument: string;
    templateSearch: string;
    templateAll: string;
    useTemplate: string;
    addTemplatePages: string;
    replaceWithTemplate: string;
    templateUndoNote: string;
    templateNone: string;
    templatePick: string;
    templateCreating: string;
    /** Pictures: the elements panel, uploads and the picture's settings. */
    shapeImage: string;
    elements: string;
    elementsSearch: string;
    elementsAll: string;
    elementsTab: string;
    uploadsTab: string;
    uploadPicture: string;
    uploadHint: string;
    pictureUploading: string;
    uploadsEmpty: string;
    pictureUploadFailed: string;
    deletePicture: string;
    deletePictureConfirm: string;
    noElements: string;
    pictureSection: string;
    pictureColour: string;
    originalColours: string;
    opacity: string;
    behindText: string;
    border: string;
    borderColour: string;
    replacePicture: string;
    replacingHint: string;
    cancelReplace: string;
    insertPicture: string;
    dragHint: string;
    closeElements: string;
    /** The guided tour of the editor. */
    tour: {
      start: string;
      next: string;
      back: string;
      skip: string;
      done: string;
      /** "{n} of {total}" */
      stepOf: string;
      steps: Record<EditorTourStep, { title: string; body: string }>;
    };
    templateCreateFailed: string;
    templateApplied: string;
    templateTooManyPages: string;
    templateNotIncluded: string;
    templatePreviewHint: string;
    templateExpandPreview: string;
    templateCollapsePreview: string;
    templateClearSearch: string;
    writtenDocument: string;
    tableBorders: string;
    templateCategories: { blank: string; legal: string; office: string; ceremony: string; career: string; business: string; agreement: string; heritage: string; publishing: string };
    align: string;
    alignLeft: string;
    alignCenter: string;
    alignRight: string;
    alignJustify: string;
    rewrite: string;
    translate: string;
    rewriting: string;
    translating: string;
    translateTo: string;
    design: string;
    info: string;
    type: string;
    script: string;
    scriptKhmer: string;
    scriptLatin: string;
    scriptMixed: string;
    font: string;
    weight: string;
    size: string;
    lineHeight: string;
    letterSpacing: string;
    spacingAfter: string;
    alignment: string;
    colour: string;
    none: string;
    selectBlock: string;
    addBlock: string;
    deleteBlock: string;
    pageOf: string;
    page: string;
    zoomIn: string;
    zoomOut: string;
    zoomFitWidth: string;
    zoomFitPage: string;
    zoomActualSize: string;
    zoomLevel: string;
    stillProcessing: string;
    failedHere: string;
    infoName: string;
    infoType: string;
    infoSize: string;
    infoPages: string;
    infoWords: string;
    infoVersion: string;
    infoCreated: string;
    infoUpdated: string;
    emptyPage: string;
    loading: string;
    notFound: string;
    regular: string;
    semibold: string;
    boldWeight: string;
    original: string;
    edited: string;
    folders: string;
    moveTo: string;
    movedToFolder: string;
    genDocs: {
      title: string;
      subtitle: string;
      saved: string;
      generate: string;
      sectionTitle: string;
      showing: string;
      noneShown: string;
      searchPlaceholder: string;
      allFormats: string;
      newest: string;
      oldest: string;
      empty: string;
      noMatches: string;
      clearFilters: string;
      edit: string;
      download: string;
      rename: string;
      delete: string;
      deleteConfirm: string;
      cancel: string;
      loading: string;
    };
    originalUnavailable: string;
    onePage: string;
    oneFile: string;
    searchPlaceholder: string;
    statFiles: string;
    statSize: string;
    statUpdated: string;
    selectAll: string;
    selected: string;
    deleteSelected: string;
    deleteSelectedConfirm: string;
    viewGrid: string;
    viewList: string;
    sortBy: string;
    sortNameAsc: string;
    sortNameDesc: string;
    sortNewest: string;
    sortOldest: string;
    sortSize: string;
    filter: string;
    filterAll: string;
    filterReady: string;
    filterProcessing: string;
    filterFailed: string;
    filterImages: string;
    filterPdfs: string;
    showingRange: string;
    perPage: string;
    prevPage: string;
    nextPage: string;
    uploadFolder: string;
    skippedFiles: string;
    moreActions: string;
    downloadOriginal: string;
    retranscribe: string;
    retranscribeConfirm: string;
    noMatches: string;
    toolSelect: string;
    toolRegion: string;
    toolText: string;
    toolSelectHint: string;
    toolRegionHint: string;
    toolTextHint: string;
    pagesPanel: string;
    addPage: string;
    hidePages: string;
    showPages: string;
    fullscreen: string;
    exitFullscreen: string;
    bulletList: string;
    typeTable: string;
    insert: string;
    insertText: string;
    insertTable: string;
    insertRect: string;
    insertEllipse: string;
    insertLine: string;
    paper: string;
    portrait: string;
    landscape: string;
    marginMm: string;
    pageSettings: string;
    documentStyle: string;
    pageOverflow: string;
    tableSection: string;
    rowAbove: string;
    rowBelow: string;
    colLeft: string;
    colRight: string;
    deleteRow: string;
    deleteColumn: string;
    headerRow: string;
    cellLabel: string;
    shapeSection: string;
    shapeRect: string;
    shapeEllipse: string;
    shapeLine: string;
    strokeColour: string;
    fillColour: string;
    noFill: string;
    strokeWidth: string;
    flipLine: string;
    deleteShape: string;
    tableNoAi: string;
    folderActions: string;
    uncertainBanner: string;
    uncertainNext: string;
    uncertainBlockDone: string;
    uncertainAllDone: string;
  };
  message: {
    thinking: string;
    preparing: string;
    readingDocument: string;
    searching: string;
    analyzingDocument: string;
    generating: string;
    stopped: string;
    retry: string;
    serviceNotice: string;
    regenerate: string;
  };
  suggestions: {
    quickActionsTitle: string;
    followUpsTitle: string;
    refresh: string;
    refreshing: string;
    loading: string;
    failed: string;
    tryAgain: string;
    limitReached: string;
    translateTo: string;
    askQuestion: string;
    actions: {
      explain_more: string;
      summarize: string;
      create_table: string;
      find_sources: string;
      translate: string;
      get_examples: string;
      generate_code: string;
      create_quiz: string;
      compare: string;
      create_document: string;
      extract_text: string;
    };
    languageNames: { km: string; en: string; fr: string; zh: string };
  };
  modes: {
    chat: { name: string; desc: string };
    translate: { name: string; desc: string };
    search: { name: string; desc: string };
    code: { name: string; desc: string };
    image: { name: string; desc: string };
  };
  /** The mode picker in the chat box. */
  modeMenu: { title: string; hint: string };
  welcome: {
    greeting: string;
    headlineStart: string;
    headlineHighlight: string;
    subtitle: string;
    quickPromptsLabel: string;
    cards: {
      angkor: { badge: string; title: string; subtitle: string; desc: string; prompt: string };
      language: { badge: string; title: string; subtitle: string; desc: string; prompt: string };
      history: { badge: string; title: string; subtitle: string; desc: string; prompt: string };
      tech: { badge: string; title: string; subtitle: string; desc: string; prompt: string };
      economy: { badge: string; title: string; subtitle: string; desc: string; prompt: string };
    };
    pills: {
      popular: { label: string; prompt: string };
      angkor: { label: string; prompt: string };
      laws: { label: string; prompt: string };
      policies: { label: string; prompt: string };
      startup: { label: string; prompt: string };
      python: { label: string; prompt: string };
    };
  };
  settings: {
    title: string;
    tabs: {
      profile: string;
      appearance: string;
      models: string;
      shortcuts: string;
      logs: string;
    };
    languageLabel: string;
    languageDesc: string;
    themeLabel: string;
    fontLabel: string;
    modelLabel: string;
    close: string;
    prefs: {
      tabGeneral: string;
      tabAccount: string;
      tabPrivacy: string;
      descGeneral: string;
      descAppearance: string;
      descModels: string;
      descAccount: string;
      descPrivacy: string;
      interfaceLanguage: string;
      interfaceLanguageDesc: string;
      replyLanguage: string;
      replyLanguageDesc: string;
      replyAuto: string;
      replyAutoDesc: string;
      intensity: string;
      intensityDesc: string;
      subtle: string;
      balanced: string;
      vivid: string;
      wallpaper: string;
      wallpaperDesc: string;
      voice: string;
      voiceDesc: string;
      guestTitle: string;
      guestBody: string;
      localTitle: string;
      localBody: string;
      clearAll: string;
      confirmClear: string;
      confirmYes: string;
      cancel: string;
      cleared: string;
      serverTitle: string;
      serverBody: string;
      done: string;
      modelsCloud: string;
      modelsLocal: string;
      modelsOtherCloud: string;
    };
  };
  directory: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    allSectors: string;
    noResults: string;
    viewDetails: string;
    close: string;
    askAi: string;
    askAbout: string;
    visitWebsite: string;
  };
  documentsModal: {
    title: string;
    subtitle: string;
    noDocs: string;
    upload: string;
    selectForChat: string;
  };
  bookmarksModal: {
    title: string;
    subtitle: string;
    noPins: string;
  };
  /** The News page. */
  newsPanel: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    openSearch: string;
    closeSearch: string;
    refresh: string;
    categoriesLabel: string;
    allNews: string;
    languageLabel: string;
    langAll: string;
    langKhmer: string;
    langEnglish: string;
    clearDate: string;
    loading: string;
    empty: string;
    featured: string;
    readDetails: string;
    askAI: string;
    bookmark: string;
    removeBookmark: string;
    latest: string;
    page: string;
    moreSoon: string;
    prevPage: string;
    nextPage: string;
    pageN: string;
    filterByDate: string;
    trending: string;
    updated: string;
    prevMonth: string;
    nextMonth: string;
    clearFilter: string;
    today: string;
    back: string;
    aiSummary: string;
    generating: string;
    summaryFailed: string;
    readOriginal: string;
    readFull: string;
    basisExcerpt: string;
    basisHeadline: string;
    loadFailed: string;
    justNow: string;
    preparing: string;
    askPrompt: string;
    keyPoints: string;
    translation: string;
    basisArticle: string;
    translatedFrom: string;
    aiCaution: string;
    showSources: string;
    hideSources: string;
    fromArticle: string;
    unchecked: string;
    alsoReported: string;
    askAboutNews: string;
    readOriginalShort: string;
    share: string;
    linkCopied: string;
    shareFailed: string;
    fullArticle: string;
    openingNote: string;
    continueReading: string;
    noOpening: string;
    relatedNews: string;
    viewAll: string;
    photoCredit: string;
    video: string;
    videoCredit: string;
    moreVideos: string;
    categories: Record<string, string>;
    regions: { Cambodia: string; World: string };
  };
}

export const TRANSLATIONS: Record<Locale, TranslationSchema> = {
  // ─────────────────────────────────────────────────────────────
  // 🇰🇭 KHMER (DEFAULT SOVEREIGN LANGUAGE)
  // ─────────────────────────────────────────────────────────────
  km: {
    common: {
      appName: "Sastra AI",
      tagline: "ជំនួយការឆ្លាតវៃរបស់អ្នក",
      wisdomQuote: "“ចេះ ឈ្នះ ងងឹត”",
      wisdomSub: "ចំណេះដឹងជាអំណាច",
      loading: "កំពុងដំណើរការ...",
      save: "រក្សាទុក",
      cancel: "បោះបង់",
      close: "បិទ",
      delete: "លុប",
      clear: "សម្អាត",
      send: "ផ្ញើសារ",
      search: "ស្វែងរក",
      copy: "ចម្លង",
      copied: "បានចម្លង!",
      share: "ចែករំលែក",
      download: "ទាញយក",
      guest: "ភ្ញៀវ",
      admin: "រាជអ្នកគ្រប់គ្រង",
      member: "សមាជិកផ្លូវការ",
    },
    nav: {
      home: "ទំព័រដើម",
      history: "ប្រវត្តិសន្ទនា",
      documents: "ឯកសារយោង",
      news: "ព័ត៌មាន",
      settings: "ការកំណត់",
      newChat: "ជជែក",
      startNewChat: "ចាប់ផ្តើមការសន្ទនាថ្មី",
      collapseSidebar: "បង្រួមរបារចំហៀង (Ctrl+B)",
      expandSidebar: "ពង្រីករបារចំហៀង",
      suggestedTopics: "ប្រធានបទណែនាំ",
      noPastConversations: "មិនទាន់មានប្រវត្តិសន្ទនានៅឡើយទេ",
      recent: "ការសន្ទនាថ្មីៗ",
      conversationsHint: "ការសន្ទនារបស់អ្នកនឹងបង្ហាញនៅទីនេះ។",
      deleteConversation: "លុបការសន្ទនា",
      today: "ថ្ងៃនេះ",
      yesterday: "ម្សិលមិញ",
      previous7Days: "៧ ថ្ងៃកន្លងមក",
      previous30Days: "៣០ ថ្ងៃកន្លងមក",
      noConversationsMatch: "រកមិនឃើញការសន្ទនាដែលត្រូវគ្នាទេ។",
      learning: "ការសិក្សា",
      clearAll: "លុបទាំងអស់",
    },
    learning: {
      title: "ការសិក្សា",
      subtitle: "វគ្គសិក្សា មេរៀន និងចំណេះដឹងដែលរៀបចំជាប្រព័ន្ធពី Sastra AI។",
      start: "ចាប់ផ្ដើមរៀន",
      comingSoon: "នឹងមកដល់ឆាប់ៗ",
      lessonsCount: "{n} មេរៀន",
      progress: "បានរៀនរួច {done} ក្នុងចំណោម {total}",
      allMajors: "មុខជំនាញទាំងអស់",
      mapHint: "ចុចលើប្រធានបទ ដើម្បីរៀន។ ចុចព្រួញ ដើម្បីបើក ឬបិទមែក។ អូសដើម្បីផ្លាស់ទី និងរំកិលដើម្បីពង្រីក។",
      expandAll: "បើកទាំងអស់",
      collapseAll: "បិទទាំងអស់",
      fit: "សមនឹងអេក្រង់",
      zoomIn: "ពង្រីក",
      zoomOut: "បង្រួម",
      openBranch: "បើកមែក៖ {name}",
      closeBranch: "បិទមែក៖ {name}",
      overview: "ទិដ្ឋភាពទូទៅ",
      lessonLoading: "កំពុងសរសេរមេរៀនរបស់អ្នក…",
      lessonSlow: "មេរៀនថ្មីអាចត្រូវការពេល ១ ទៅ ២ នាទី ដើម្បីសរសេរជាលើកដំបូង។ បន្ទាប់មក វានឹងបើកភ្លាមៗ។",
      resizePanel: "ប្តូរទំហំផ្ទាំងមេរៀន (អូស ឬប្រើគ្រាប់ចុចព្រួញ · ចុចពីរដងដើម្បីកំណត់ឡើងវិញ)",
      lessonFailed: "មិនអាចសរសេរមេរៀននេះបានទេនៅពេលនេះ។",
      retry: "ព្យាយាមម្ដងទៀត",
      markDone: "សម្គាល់ថារៀនរួច",
      doneLabel: "រៀនរួច",
      nextTopic: "ប្រធានបទបន្ទាប់",
      askPlaceholder: "សួរអំពីមេរៀននេះ…",
      send: "ផ្ញើ",
      you: "អ្នក",
      tutor: "Sastra AI",
      closeLesson: "បិទមេរៀន",
      loadFailed: "មិនអាចផ្ទុកផែនទីបានទេ។",
      lessonFrom: "មេរៀនដែលបានរក្សាទុក",
      askSimpler: "ពន្យល់ឱ្យងាយជាងនេះ",
      askExample: "ផ្ដល់ឧទាហរណ៍មួយទៀត",
      askQuiz: "តេស្តចំណេះដឹងខ្ញុំ",
      askRealWorld: "តើវាប្រើក្នុងជីវិតពិតនៅឯណា?",
      thinking: "កំពុងគិត…",
      stop: "បញ្ឈប់",
      searchPlaceholder: "ស្វែងរកមេរៀន វគ្គសិក្សា ប្រធានបទ…",
      clearSearch: "សម្អាតការស្វែងរក",
      continueBadge: "បន្តការសិក្សា",
      startBadge: "ចាប់ផ្ដើមនៅទីនេះ",
      continueCta: "បន្តរៀន",
      reviewCta: "រំលឹកមេរៀន",
      upNext: "បន្ទាប់៖ {name}",
      courseDone: "អ្នកបានរៀនចប់គ្រប់មេរៀនហើយ។ អាចរំលឹកឡើងវិញបានគ្រប់ពេល។",
      progressPct: "{done} ក្នុងចំណោម {total} មេរៀន ({pct}%)",
      allCourses: "វគ្គសិក្សាទាំងអស់",
      allPaths: "ផ្លូវសិក្សាទាំងអស់",
      searchResults: "វគ្គសិក្សា",
      topicResults: "មេរៀន និងប្រធានបទ",
      searching: "កំពុងស្វែងរក…",
      noResults: "រកមិនឃើញអ្វីដែលត្រូវនឹង «{q}» ទេ។",
      noCourses: "មិនទាន់មានវគ្គសិក្សានៅទីនេះទេ។",
      sortLabel: "តម្រៀប",
      sortRecommended: "ណែនាំ",
      sortName: "តាមឈ្មោះ",
      sortProgress: "តាមវឌ្ឍនភាព",
      gridView: "បង្ហាញជាក្រឡា",
      listView: "បង្ហាញជាបញ្ជី",
      myLearning: "ការសិក្សារបស់ខ្ញុំ",
      coursesStarted: "វគ្គកំពុងរៀន",
      lessonsDone: "មេរៀនបានរៀនរួច",
      lessonsLeft: "មេរៀននៅសល់",
      overallProgress: "វឌ្ឍនភាព",
      myLearningEmpty: "ចាប់ផ្ដើមវគ្គសិក្សាមួយ ហើយវឌ្ឍនភាពរបស់អ្នកនឹងបង្ហាញនៅទីនេះ។",
      recommended: "ណែនាំសម្រាប់អ្នក",
      readyNow: "រួចរាល់",
      readyHint: "មេរៀននេះសរសេររួចហើយ៖ បើកបានភ្លាមៗ",
      goalTitle: "គោលដៅសិក្សា",
      goalText: "រៀន {n} មេរៀនក្នុងសប្តាហ៍នេះ",
      goalEmpty: "កំណត់គោលដៅប្រចាំសប្តាហ៍ ដើម្បីរៀនបានទៀងទាត់។",
      goalReached: "សម្រេចគោលដៅសប្តាហ៍នេះហើយ។ ល្អណាស់!",
      setGoal: "កំណត់គោលដៅ",
      changeGoal: "ប្ដូរគោលដៅ",
      goalPick: "ចំនួនមេរៀនក្នុងមួយសប្តាហ៍",
      removeGoal: "លុបគោលដៅ",
      cancel: "បោះបង់",
      categories: {technology: "បច្ចេកវិទ្យា និង AI", business: "អាជីវកម្ម", languages: "ភាសា", science: "វិទ្យាសាស្ត្រ និងគណិតវិទ្យា", engineering: "វិស្វកម្ម", social: "វិទ្យាសាស្ត្រសង្គម", health: "សុខាភិបាល", arts: "សិល្បៈ និងការរចនា", agriculture: "កសិកម្ម"},
    },
    codeLab: {
      title: "Code Lab",
      backToLesson: "ត្រឡប់ទៅមេរៀនវិញ",
      backToLearning: "ត្រឡប់ទៅការសិក្សាវិញ",
      opening: "កំពុងបើក Code Lab…",
      notFound: "មិនអាចបើកគម្រោងនេះបានទេ។",
      projectTitle: "ឈ្មោះគម្រោង",
      saved: "បានរក្សាទុក",
      saving: "កំពុងរក្សាទុក…",
      unsaved: "មិនទាន់រក្សាទុក",
      saveFailed: "រក្សាទុកមិនបាន",
      run: "ដំណើរការ",
      runShortcut: "ដំណើរការ (Ctrl+Enter)",
      stop: "បញ្ឈប់",
      loadingPython: "កំពុងផ្ទុក Python… (ការដំណើរការលើកដំបូងត្រូវចំណាយពេលបន្តិច)",
      running: "កំពុងដំណើរការ…",
      finished: "បានបញ្ចប់ក្នុងរយៈពេល {s} វិនាទី",
      failed: "បានឈប់ដោយសារមានកំហុស",
      stopped: "បានបញ្ឈប់។",
      timedOut: "បានបញ្ឈប់ក្រោយ {s} វិនាទី។ តើមាន Loop ដែលមិនចេះចប់ទេ?",
      cantRun: "មិនអាចដំណើរការ {name} បានទេ។ សូមបើកឯកសារ .py .js ឬ .html។",
      needsInput: "កម្មវិធីរបស់អ្នកសុំទិន្នន័យបញ្ចូល។ សូមវាយក្នុងផ្ទាំងទិន្នន័យបញ្ចូល មួយបន្ទាត់សម្រាប់ input() នីមួយៗ រួចដំណើរការម្ដងទៀត។",
      explorer: "ឯកសារ (Explorer)",
      newFile: "ឯកសារថ្មី",
      newFilePlaceholder: "name.py",
      rename: "ប្ដូរឈ្មោះ",
      deleteFile: "លុប {name}",
      confirmDelete: "ចុចម្ដងទៀតដើម្បីលុប",
      badName: "ប្រើអក្សរឡាតាំង លេខ - និង _ ហើយបញ្ចប់ដោយ .py .js .html .css .json .txt .md ឬ .csv",
      nameTaken: "មានឯកសារឈ្មោះ {name} រួចហើយ។",
      closeTab: "បិទ {name}",
      noFileOpen: "សូមបើកឯកសារមួយពី Explorer។",
      output: "លទ្ធផល",
      input: "ទិន្នន័យបញ្ចូល",
      preview: "មើលជាមុន",
      clearOutput: "សម្អាតលទ្ធផល",
      expandPanel: "ពង្រីកផ្ទាំង",
      shrinkPanel: "បង្រួមផ្ទាំង",
      inputHelp: "បន្ទាត់ដែលកម្មវិធីរបស់អ្នកអានដោយ input() មួយបន្ទាត់ម្ដងៗ។",
      noOutput: "ដំណើរការកូដរបស់អ្នក (Ctrl+Enter) ដើម្បីមើលអ្វីដែលវាបង្ហាញ។",
      askAboutError: "សួរ Sastra AI អំពីកំហុសនេះ",
      exercise: "លំហាត់",
      checkAnswer: "ពិនិត្យចម្លើយរបស់ខ្ញុំ",
      checking: "កំពុងពិនិត្យ…",
      allPassed: "ឆ្លងកាត់ការពិនិត្យទាំង {n}។ ល្អណាស់!",
      somePassed: "ឆ្លងកាត់ {passed} ក្នុងចំណោម {total} ការពិនិត្យ",
      showHint: "បង្ហាញតម្រុយ",
      showSolution: "បង្ហាញចម្លើយ",
      hideSolution: "លាក់ចម្លើយ",
      ai: "Sastra AI",
      aiIntro: "សួរអំពីកូដរបស់អ្នក៖ កំហុសមានន័យអ្វី ហេតុអ្វីអ្វីមួយមិនដំណើរការ ឬត្រូវធ្វើអ្វីមួយយ៉ាងដូចម្ដេច។",
      aiPlaceholder: "សួរអំពីកូដរបស់អ្នក…",
      explainError: "ពន្យល់កំហុសចុងក្រោយ",
      send: "ផ្ញើ",
      thinking: "កំពុងគិត…",
      aiFailed: "មិនអាចសរសេរចម្លើយបាននៅពេលនេះទេ។",
      projects: "គម្រោងរបស់ខ្ញុំ",
      noProjects: "មិនទាន់មានគម្រោងផ្សេងទៀតទេ។",
      deleteProject: "លុប {name}",
      lnCol: "បន្ទាត់ {line} ជួរឈរ {col}",
      inBrowser: "ដំណើរការក្នុង Browser របស់អ្នក",
      closePanel: "បិទផ្ទាំង",
      openInLab: "បើកក្នុង Code Lab",
      practice: "អនុវត្តក្នុង Code Lab",
      practiceLoading: "កំពុងសរសេរលំហាត់…",
      practiceNone: "មេរៀននេះគ្មានលំហាត់សរសេរកូដទេ",
      practiceFailed: "មិនអាចសរសេរលំហាត់បានទេ។ សូមព្យាយាមម្ដងទៀត។",
      openFailed: "Code Lab មិនអាចបើកវាបានទេ។ សូមព្យាយាមម្ដងទៀត។",
    },
    topics: {
      angkor: {
        title: "អំពី អង្គរវត្ត",
        sub: "ស្ថាបត្យកម្ម និងប្រវត្តិសាស្ត្រ",
        prompt: "សូមរៀបរាប់អំពីប្រវត្តិ និងស្ថាបត្យកម្មដ៏អស្ចារ្យនៃប្រាសាទអង្គរវត្ត និងចក្រភពខ្មែរបុរាណ។",
      },
      language: {
        title: "ភាសាខ្មែរ",
        sub: "វេយ្យាករណ៍ និងពាក្យពេចន៍",
        prompt: "សូមបង្រៀនពាក្យគួរសម ឃ្លាសន្ទនាប្រចាំថ្ងៃ និងវេយ្យាករណ៍ភាសាខ្មែរ។",
      },
      history: {
        title: "ប្រវត្តិសាស្ត្រ",
        sub: "សម័យកាលសំខាន់ៗនៃកម្ពុជា",
        prompt: "សូមរៀបរាប់អំពីប្រវត្តិសាស្ត្រប្រទេសកម្ពុជាពីសម័យហ្វូណន ចេនឡា រហូតដល់បច្ចុប្បន្ន។",
      },
      tech: {
        title: "បច្ចេកវិទ្យា",
        sub: "Tech Ecosystem & AI",
        prompt: "តើប្រព័ន្ធអេកូឡូស៊ីបច្ចេកវិទ្យា Tech Startup និង AI នៅកម្ពុជាមានការវិវត្តយ៉ាងណាខ្លះ?",
      },
      economy: {
        title: "សេដ្ឋកិច្ច",
        sub: "បាគង និងសេដ្ឋកិច្ចឌីជីថល",
        prompt: "សូមបង្ហាញអំពីស្ថានភាពសេដ្ឋកិច្ច ប្រព័ន្ធធនាគារឌីជីថល បាគង (Bakong) និងការវិនិយោគនៅកម្ពុជា។",
      },
    },
    topbar: {
      directory: "បញ្ជីឈ្មោះធុរកិច្ច",
      docs: "ឯកសារ",
      notifications: "ការជូនដំណឹង",
      account: "គណនីអ្នកប្រើប្រាស់",
      profile: "ព័ត៌មានគណនី",
      settingsAndModels: "ការកំណត់ & ម៉ាស៊ីន AI",
      adminConsole: "ផ្ទាំងគ្រប់គ្រង (Admin)",
      signOut: "ចាកចេញ",
      signIn: "ចូលប្រើប្រាស់",
      createAccount: "បង្កើតគណនី",
      allSystemsNormal: "ប្រព័ន្ធដំណើរការរលូន ១០០% ដោយគ្មានបញ្ហា។",
      docsReferenced: "ឯកសារយោងត្រូវបានជ្រើសរើស",
    },
    docGen: {
      button: "បង្កើតឯកសារ",
      title: "បង្កើតឯកសារថ្មី",
      subtitle: "សរសេរអ្វីដែលអ្នកចង់បង្កើត ហើយ Sastra AI នឹងសរសេរឯកសារពេញលេញសម្រាប់អ្នក។",
      prompt: "ការណែនាំ",
      promptPlaceholder: "ឧ. សរសេររបាយការណ៍វិភាគទីផ្សារអំពី AI នៅកម្ពុជា...",
      format: "ទម្រង់",
      generate: "បង្កើតឯកសារ",
      generating: "កំពុងបង្កើត...",
      drafting: "កំពុងសរសេរឯកសារ សូមរង់ចាំបន្តិច...",
      download: "ទាញយក",
      again: "បង្កើតម្តងទៀត",
      close: "បិទ",
      error: "មានបញ្ហាកើតឡើង។ សូមព្យាយាមម្តងទៀត។",
      examples: "ឧទាហរណ៍៖",
      example1: "សរសេររបាយការណ៍វិភាគទីផ្សារ AI នៅកម្ពុជា",
      example2: "បង្កើតផែនការគម្រោងអាជីពជាមួយសេចក្តីសង្ខេប និងថវិកា",
      viewInFiles: "មើលក្នុងឯកសាររបស់ខ្ញុំ",
    },
    input: {
      placeholder: "សួរ Sastra AI អ្វីក៏បាន…",
      shortcuts: "ចុច Enter ដើម្បីផ្ញើ · Shift + Enter ដើម្បីចុះបន្ទាត់ · វាយ / សម្រាប់ផ្លូវកាត់ · វាយ @ ដើម្បីភ្ជាប់ឯកសារ ព័ត៌មាន ឬមេរៀន",
      shortcutsHelp: "↑ ↓ ជ្រើសរើស · Enter បញ្ជាក់ · Esc បិទ",
      attachImages: "ភ្ជាប់រូបភាព",
      voiceInput: "បញ្ចូលសំឡេង",
      stopListening: "បញ្ឈប់ការស្តាប់",
      sendMessage: "ផ្ញើសារ (Enter)",
      stopGenerating: "បញ្ឈប់ការបង្កើត",
      clearInput: "សម្អាតប្រអប់អក្សរ",
      slashTitle: "ឯកសាររបស់ខ្ញុំ",
      docsFolders: "ថតឯកសាររបស់អ្នក — ជ្រើសឯកសារមួយដើម្បីសង្ខេប",
      docsBack: "ត្រឡប់ទៅថត",
      docsNoFolders: "មិនទាន់មានថតទេ។ សូមផ្ទុកឯកសារឡើងក្នុង «ឯកសាររបស់ខ្ញុំ» ជាមុនសិន។",
      docsOpenFiles: "បើកឯកសាររបស់ខ្ញុំ",
      docsEmptyFolder: "ថតនេះមិនទាន់មានឯកសារទេ។",
      docsNotReady: "កំពុងចម្លងអត្ថបទ…",
      docsFailed: "ការចម្លងបរាជ័យ",
      docsNoMatch: "រកមិនឃើញ «{q}» ទេ។",
      summarizeDoc: "សូមសង្ខេបឯកសារ «{name}»៖ ចំណុចសំខាន់ៗ ព័ត៌មានគន្លឹះ (ឈ្មោះ កាលបរិច្ឆេទ លេខ) និងគោលបំណងរបស់ឯកសារ។",
      askingAbout: "កំពុងសួរអំពី",
      removeDoc: "ដកចេញ",
      docsHint: "វាយ / ដើម្បីជ្រើសឯកសារពីថតរបស់អ្នក",
      mentionTitle: "បន្ថែមទៅសាររបស់អ្នក",
      mentionDocuments: "ឯកសារ",
      mentionDocumentsHint: "ឯកសារក្នុងថតរបស់អ្នក",
      mentionNews: "ព័ត៌មាន",
      mentionNewsHint: "ព័ត៌មានថ្មីៗ",
      mentionLearning: "ការសិក្សា",
      mentionLearningHint: "មេរៀនតាមជំនាញនីមួយៗ",
      mentionLessonReady: "មានមេរៀនរួចហើយ",
      mentionNoDocs: "មិនទាន់មានឯកសារទេ។",
      mentionNoNews: "មិនទាន់មានព័ត៌មានទេ។",
      mentionLimit: "សារមួយអាចភ្ជាប់បានតែ {n} ធាតុប៉ុណ្ណោះ។",
      mentionLoadFailed: "មិនអាចផ្ទុកបញ្ជីនេះបានទេ។",
      mentionKindDoc: "ឯកសារ",
      mentionKindNews: "ព័ត៌មាន",
      mentionKindLesson: "មេរៀន",
    },
    files: {
      navMyFiles: "ឯកសារ",
      title: "ថតឯកសាររបស់ខ្ញុំ",
      subtitle: "ផ្ទុកឡើង PDF និងរូបភាព — Sastra AI នឹងចម្លងជាអត្ថបទដែលអ្នកអាចកែសម្រួលបាន។",
      newFolder: "ថតឯកសារថ្មី",
      folderNamePlaceholder: "ឈ្មោះថតឯកសារ",
      create: "បង្កើត",
      rename: "ប្តូរឈ្មោះ",
      delete: "លុប",
      deleteFolderConfirm: "លុបថតនេះ និងឯកសារទាំងអស់ក្នុងនោះ? សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ។",
      deleteFileConfirm: "លុបឯកសារនេះ? សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ។",
      cancel: "បោះបង់",
      noFolders: "បង្កើតថតឯកសារមួយ ដើម្បីចាប់ផ្តើមផ្ទុកឡើងឯកសារ។",
      emptyFolder: "ទម្លាក់ PDF ឬរូបភាពនៅទីនេះ ឬជ្រើសរើសឯកសារដើម្បីផ្ទុកឡើង។",
      upload: "ផ្ទុកឡើងឯកសារ",
      dropHere: "ទម្លាក់ឯកសារដើម្បីផ្ទុកឡើង",
      acceptedTypes: "PDF, PNG, JPEG ឬ WebP · មិនលើស 25 MB · មិនលើស ៣០ ទំព័រ",
      uploading: "កំពុងផ្ទុកឡើង…",
      uploaded: "បានផ្ទុកឡើង {n} ឯកសារ",
      processing: "កំពុងចម្លងអត្ថបទ…",
      processingPages: "កំពុងចម្លងទំព័រ {done} នៃ {total}…",
      ready: "រួចរាល់",
      failed: "បរាជ័យ",
      retry: "ព្យាយាមម្តងទៀត",
      open: "បើក",
      pagesCount: "{n} ទំព័រ",
      wordsCount: "{n} ពាក្យ",
      trainingConsent: "ជួយកែលម្អការអានអក្សរខ្មែរ",
      trainingConsentHelp: "អនុញ្ញាតឱ្យ Sastra AI ប្រើឯកសារនេះ និងការកែតម្រូវរបស់អ្នក ដើម្បីសាកល្បង និងបណ្តុះបណ្តាលការអានអក្សរខ្មែររបស់វា។ បិទជាលំនាំដើម ហើយអ្នកអាចបិទវិញបានគ្រប់ពេល ប៉ុន្តែឯកសារដែលបានប្រើក្នុងការបណ្តុះបណ្តាលរួចហើយ មិនអាចដកចេញពីម៉ូដែលដែលបានបណ្តុះបណ្តាលបានទេ។",
      trainingConsentFailed: "មិនអាចរក្សាទុកជម្រើសនេះបានទេ។",
      filesCount: "{n} ឯកសារ",
      uploadFailed: "មិនអាចផ្ទុកឡើង {name} បានទេ៖ {reason}",
      unsupported: "{name} មិនមែនជា PDF ឬរូបភាពទេ។",
      tooBig: "{name} ធំជាង 25 MB។",
      back: "ត្រឡប់ទៅថតឯកសារ",
      saved: "បានរក្សាទុក",
      saving: "កំពុងរក្សាទុក…",
      unsaved: "មិនទាន់រក្សាទុក",
      saveFailed: "មិនអាចរក្សាទុកបាន — កំពុងព្យាយាមម្តងទៀត",
      conflict: "ឯកសារនេះត្រូវបានកែប្រែនៅកន្លែងផ្សេង។ សូមផ្ទុកឡើងវិញ ដើម្បីមើលកំណែចុងក្រោយ។",
      reload: "ផ្ទុកឡើងវិញ",
      viewOriginal: "ច្បាប់ដើម",
      viewEdited: "កែសម្រួល",
      viewSide: "ទន្ទឹមគ្នា",
      showBoxes: "បង្ហាញប្រអប់",
      hideBoxes: "លាក់ប្រអប់",
      export: "នាំចេញ",
      exportDocx: "Word (.docx)",
      exportPdf: "PDF",
      exportMd: "Markdown",
      exporting: "កំពុងរៀបចំឯកសារ…",
      undo: "មិនធ្វើវិញ",
      redo: "ធ្វើវិញ",
      typeTitle: "ចំណងជើង",
      typeHeading: "ចំណងជើងរង",
      typeBody: "អត្ថបទ",
      typeCaption: "ពាក្យពន្យល់",
      typeList: "ធាតុបញ្ជី",
      bold: "ដិត",
      italic: "ទ្រេត",
      underline: "គូសបន្ទាត់ក្រោម",
      textColor: "ពណ៌អក្សរ",
      highlight: "ពណ៌បន្លិច",
      textSection: "តួអក្សរ",
      paragraphSection: "កថាខណ្ឌ",
      customColour: "ពណ៌ផ្សេងទៀត",
      colourNames: { ink: "ខ្មៅ", grey: "ប្រផេះ", gold: "មាស", red: "ក្រហម", blue: "ខៀវ", green: "បៃតង", yellow: "លឿង", mint: "បៃតងខ្ចី", pink: "ផ្កាឈូក", sky: "ខៀវខ្ចី" },
      freeLayout: "ប្លង់សេរី",
      freeLayoutOn: "ប្លង់សេរី៖ ផ្លាស់ទីប្លុកបានគ្រប់ទីកន្លែង ដូចស្លាយ",
      freeLayoutOff: "ត្រឡប់ទៅប្លង់ឯកសារ",
      freeHint: "អូសដើម្បីផ្លាស់ទី · ចុចពីរដងដើម្បីកែអត្ថបទ · គ្រាប់ចុចព្រួញដើម្បីរំកិល",
      arrange: "ទីតាំង និងទំហំ",
      posX: "ទីតាំងផ្ដេក (X)",
      posY: "ទីតាំងបញ្ឈរ (Y)",
      boxWidth: "ទទឹង",
      boxHeight: "កម្ពស់",
      alignToPage: "តម្រឹមនឹងទំព័រ",
      bringForward: "នាំទៅមុខ",
      sendBackward: "បញ្ជូនទៅក្រោយ",
      duplicate: "ចម្លង",
      freeLayoutTip: "ចង់ផ្លាស់ទីចំណងជើង តារាង ឬអត្ថបទទៅកន្លែងណាក៏បាន ដូចកែស្លាយក្នុង Canva ឬ PowerPoint? បើកប្លង់សេរី។",
      freeLayoutWordNote: "PDF រក្សាទីតាំងនេះពិតប្រាកដ។ Word និង Markdown រៀបប្លុកពីលើចុះក្រោម។",
      alignPage: { left: "តម្រឹមឆ្វេង", center: "ចំកណ្ដាលផ្ដេក", right: "តម្រឹមស្ដាំ", top: "តម្រឹមលើ", middle: "ចំកណ្ដាលបញ្ឈរ", bottom: "តម្រឹមក្រោម" },
      templates: "ពុម្ពឯកសារ",
      templatesIntro: "ចាប់ផ្ដើមពីឯកសារខ្មែរដែលរៀបចំរួចជាស្រេច ហើយបំពេញកន្លែងចុចៗ។",
      newDocument: "ឯកសារថ្មី",
      templateSearch: "ស្វែងរកពុម្ព",
      templateAll: "ទាំងអស់",
      useTemplate: "ប្រើពុម្ពនេះ",
      addTemplatePages: "បន្ថែមជាទំព័រថ្មី",
      replaceWithTemplate: "ជំនួសឯកសារនេះ",
      templateUndoNote: "ការជំនួសអាចត្រឡប់វិញដោយចុច Ctrl+Z។",
      templateNone: "រកមិនឃើញពុម្ពដែលត្រូវគ្នា។",
      templatePick: "ជ្រើសរើសពុម្ពមួយ",
      templateCreating: "កំពុងបង្កើត…",
      shapeImage: "រូបភាព",
      elements: "ធាតុរចនា",
      elementsSearch: "ស្វែងរកធាតុរចនា",
      elementsAll: "ទាំងអស់",
      elementsTab: "ធាតុរចនា",
      uploadsTab: "រូបរបស់ខ្ញុំ",
      uploadPicture: "ផ្ទុករូបភាពឡើង",
      uploadHint: "PNG, JPEG ឬ WebP មិនលើស ៨ MB៖ ស្លាកសញ្ញា ហត្ថលេខា ឬរូបថតរបស់អ្នក។ មានតែអ្នកទេដែលឃើញរូបភាពទាំងនេះ។",
      pictureUploading: "កំពុងផ្ទុកឡើង…",
      uploadsEmpty: "មិនទាន់មានរូបភាពទេ។ ផ្ទុកស្លាកសញ្ញាស្ថាប័នរបស់អ្នកម្ដង ហើយប្រើវាក្នុងគ្រប់ឯកសារ។",
      pictureUploadFailed: "មិនអាចផ្ទុករូបភាពឡើងបានទេ។",
      deletePicture: "លុបរូបភាព",
      deletePictureConfirm: "លុប «{name}» ចេញពីរូបភាពរបស់អ្នក? ឯកសារដែលប្រើវា នឹងបង្ហាញរូបភាពទទេ។",
      noElements: "គ្មានអ្វីត្រូវនឹង «{q}» ទេ។",
      pictureSection: "រូបភាព",
      pictureColour: "ពណ៌",
      originalColours: "ពណ៌ដើម",
      opacity: "ភាពស្រអាប់",
      behindText: "នៅពីក្រោយអក្សរ",
      border: "ស៊ុម",
      borderColour: "ពណ៌ស៊ុម",
      replacePicture: "ប្ដូររូបភាព",
      replacingHint: "ជ្រើសរូបភាពមួយ ដើម្បីជំនួសរូបភាពដែលបានជ្រើស។",
      cancelReplace: "បោះបង់",
      insertPicture: "រូបភាព ឬស្លាកសញ្ញា",
      dragHint: "ចុចដើម្បីបន្ថែម ឬអូសទៅលើទំព័រ។",
      closeElements: "បិទ",
      tour: {
        start: "មើលការណែនាំ",
        next: "បន្ទាប់",
        back: "ថយក្រោយ",
        skip: "រំលង",
        done: "រួចរាល់",
        stepOf: "{n} នៃ {total}",
        steps: {
          welcome: { title: "សូមស្វាគមន៍មកកាន់កម្មវិធីកែឯកសារ", body: "តោះមើលកន្លែងសំខាន់ៗ ក្នុងរយៈពេលប្រហែលមួយនាទី។ អ្នកអាចរំលងបានគ្រប់ពេល ឬចុច ← → លើក្ដារចុច។" },
          document: { title: "ឯកសាររបស់អ្នក", body: "ឈ្មោះឯកសារ លេខកំណែ និងស្ថានភាពរក្សាទុក។ ការកែប្រែត្រូវបានរក្សាទុកដោយស្វ័យប្រវត្តិ ឬចុច Ctrl+S ដើម្បីរក្សាទុកភ្លាមៗ។" },
          view: { title: "ច្បាប់ដើម និងអត្ថបទ", body: "បង្ហាញរូបភាពស្កេនដើម អត្ថបទដែលបានកែ ឬទាំងពីរទន្ទឹមគ្នា។ បើក «បង្ហាញប្រអប់» ដើម្បីមើលកន្លែងដែលបន្ទាត់នីមួយៗត្រូវបានអាន។" },
          original: { title: "រូបភាពស្កេនដើម", body: "ចុចលើប្រអប់មួយ ដើម្បីលោតទៅកាន់អត្ថបទរបស់វា។ ប្រើឧបករណ៍ «កំណត់តំបន់» ដើម្បីគូរ ផ្លាស់ទី ឬប្ដូរទំហំប្រអប់។" },
          tools: { title: "ឧបករណ៍សម្រាប់ស្កេន", body: "«ជ្រើសរើស» (V) ជ្រើសប្រអប់ ឬប្លុក «កំណត់តំបន់» (R) គូរប្រអប់ថ្មីលើស្កេន ហើយ «អត្ថបទ» (T) បន្ថែមអត្ថបទនៅកន្លែងដែលអ្នកចុច។" },
          insert: { title: "បញ្ចូល", body: "បន្ថែមប្រអប់អត្ថបទ តារាង ឬរូបរាង៖ ចតុកោណ រង្វង់ពងក្រពើ ឬបន្ទាត់។" },
          templates: { title: "ពុម្ពឯកសារ", body: "ចាប់ផ្ដើមពីឯកសារខ្មែរដែលរៀបចំរួចជាស្រេច៖ លិខិត កិច្ចសន្យា វិញ្ញាបនបត្រ របាយការណ៍ និងច្រើនទៀត។" },
          elements: { title: "ធាតុរចនា និងស្លាកសញ្ញា", body: "បន្ថែមក្បាច់ខ្មែរ ស៊ុម បន្ទាត់ខណ្ឌ រូបតំណាង និងកន្លែងដាក់រូប ឬផ្ទុកស្លាកសញ្ញាស្ថាប័នរបស់អ្នកម្ដង ហើយប្រើវាក្នុងគ្រប់ឯកសារ។" },
          freeLayout: { title: "ប្លង់សេរី", body: "ដាក់ប្លុកនៅកន្លែងណាក៏បាននៅលើទំព័រ ដូចស្លាយ។ អូសដើម្បីផ្លាស់ទី ទាញជ្រុងដើម្បីប្ដូរទំហំ ហើយចុចពីរដងដើម្បីកែអត្ថបទ។" },
          undo: { title: "មិនធ្វើវិញ និងធ្វើវិញ", body: "ធ្វើខុស? ចុច Ctrl+Z ដើម្បីត្រឡប់ក្រោយ និង Ctrl+Y ដើម្បីធ្វើវិញ។" },
          format: { title: "ទម្រង់អត្ថបទ", body: "ជ្រើសប្លុកអត្ថបទ រួចប្ដូរប្រភេទ ពុម្ពអក្សរ ទំហំ អក្សរដិត ពណ៌ ការរំលេចពណ៌ ការតម្រឹម ឬចំណុចបញ្ជី។" },
          ai: { title: "ជំនួយការសរសេរដោយ AI", body: "បកប្រែអត្ថបទដែលបានជ្រើសទៅជាភាសាខ្មែរ អង់គ្លេស បារាំង ឬចិន ឬឱ្យ AI សរសេរឡើងវិញ។ អ្នកសម្រេចថាទទួលយក ឬបដិសេធលទ្ធផល។" },
          askAi: { title: "សួរ AI អំពីឯកសារនេះ", body: "ផ្ញើឯកសារនេះទៅកាន់ការជជែក ហើយសួរសំណួរអំពីខ្លឹមសាររបស់វា។" },
          page: { title: "ទំព័ររបស់អ្នក", body: "ចុចលើអត្ថបទណាមួយ ដើម្បីចាប់ផ្ដើមវាយ។ ប្លុកដែលបានជ្រើសមានស៊ុមព័ទ្ធជុំវិញ ហើយរបារឧបករណ៍ និងផ្ទាំងរចនាកែប្លុកនោះ។" },
          panel: { title: "ផ្ទាំងរចនា", body: "កែលម្អប្លុកដែលបានជ្រើស៖ គម្លាត ការចូលបន្ទាត់ និងពណ៌។ នៅទីនេះក៏អាចប្ដូររចនាប័ទ្មឯកសារ កែតារាង និងរៀបចំប្លុកបានដែរ។" },
          paper: { title: "ក្រដាស", body: "ជ្រើសទំហំក្រដាស (A4, Letter…) ហើយបង្វិលទំព័រឱ្យឈរ ឬផ្ដេក។" },
          export: { title: "នាំចេញ", body: "ទាញយកឯកសាររបស់អ្នកជា Word (.docx) PDF Markdown ឬអត្ថបទធម្មតា។" },
          more: { title: "ច្រើនទៀត", body: "ប្ដូរឈ្មោះ ស្វែងរក និងជំនួស របៀបផ្ដោតអារម្មណ៍ ចម្លងអត្ថបទទាំងអស់ និងភាសាផ្ទាំងកម្មវិធី។" },
          pages: { title: "ទំព័រ", body: "ផ្លាស់ទីរវាងទំព័រ បន្ថែមទំព័រថ្មី និងបង្ហាញរូបតូចៗនៃទំព័រ។" },
          zoom: { title: "ពង្រីក និងបង្រួម", body: "ពង្រីក ឬបង្រួម ធ្វើឱ្យទំព័រសមនឹងអេក្រង់ ឬបើកពេញអេក្រង់។" },
          help: { title: "មើលការណែនាំម្ដងទៀតពេលណាក៏បាន", body: "អស់ហើយ! ចុចប៊ូតុងនេះ ដើម្បីមើលការណែនាំនេះម្ដងទៀត។" },
        },
      },
      templateCreateFailed: "មិនអាចបង្កើតឯកសារបានទេ។",
      templateApplied: "បានដាក់ពុម្ព។",
      templateTooManyPages: "ឯកសារនេះនឹងលើសចំនួនទំព័រអតិបរមា។",
      templateNotIncluded: "អត្តសញ្ញាណប័ណ្ណ សំបុត្រកំណើត លិខិតឆ្លងដែន ប្លង់ដី សញ្ញាបត្រ និងឯកសារផ្សេងទៀតដែលមានតែអាជ្ញាធរទេដែលចេញបាន មិនមានជាពុម្ពទេ។ ដើម្បីធ្វើឌីជីថល សូមបញ្ចូលរូបស្កេន។",
      templatePreviewHint: "ចុចលើពុម្ពឯកសារណាមួយ ដើម្បីពង្រីកមើលអក្សរខ្មែរ ប្លង់ទំព័រ និងកន្លែងបំពេញឱ្យបានច្បាស់។",
      templateExpandPreview: "ពង្រីកផ្ទាំងមើល",
      templateCollapsePreview: "បង្រួមផ្ទាំងមើល",
      templateClearSearch: "សម្អាតការស្វែងរក",
      writtenDocument: "ឯកសារ",
      tableBorders: "បន្ទាត់ស៊ុម",
      templateCategories: { blank: "ទទេ", legal: "លិខិតបទដ្ឋានគតិយុត្ត", office: "លិខិតរដ្ឋបាល", ceremony: "ពិធីបុណ្យ និងសហគមន៍", career: "ការងារ និងវិញ្ញាបនបត្រ", business: "អាជីវកម្ម", agreement: "កិច្ចសន្យា", heritage: "ឯកសារបុរាណ", publishing: "ការបោះពុម្ពផ្សាយ" },
      align: "ការតម្រឹម",
      alignLeft: "តម្រឹមឆ្វេង",
      alignCenter: "តម្រឹមកណ្តាល",
      alignRight: "តម្រឹមស្តាំ",
      alignJustify: "តម្រឹមសងខាង",
      rewrite: "សរសេរឡើងវិញ",
      translate: "បកប្រែ",
      rewriting: "កំពុងសរសេរឡើងវិញ…",
      translating: "កំពុងបកប្រែ…",
      translateTo: "បកប្រែជា",
      design: "រចនា",
      info: "ព័ត៌មាន",
      type: "ប្រភេទ",
      script: "អក្សរ",
      scriptKhmer: "ខ្មែរ",
      scriptLatin: "ឡាតាំង",
      scriptMixed: "ចម្រុះ",
      font: "ពុម្ពអក្សរ",
      weight: "កម្រាស់",
      size: "ទំហំ",
      lineHeight: "គម្លាតបន្ទាត់",
      letterSpacing: "គម្លាតតួអក្សរ",
      spacingAfter: "គម្លាតខាងក្រោម",
      alignment: "ការតម្រឹម",
      colour: "ពណ៌",
      none: "គ្មាន",
      selectBlock: "ជ្រើសរើសប្លុកអត្ថបទនៅលើទំព័រ ដើម្បីកំណត់រចនាប័ទ្ម។",
      addBlock: "បន្ថែមប្លុកអត្ថបទ",
      deleteBlock: "លុបប្លុក",
      pageOf: "ទំព័រ {n} នៃ {total}",
      page: "ទំព័រ {n}",
      zoomIn: "ពង្រីក",
      zoomOut: "បង្រួម",
      zoomFitWidth: "សមនឹងទទឹង",
      zoomFitPage: "សមនឹងទំព័រ",
      zoomActualSize: "ទំហំដើម (១០០%)",
      zoomLevel: "ពង្រីក-បង្រួម",
      stillProcessing: "Sastra AI កំពុងចម្លងអត្ថបទពីឯកសារនេះ…",
      failedHere: "ការចម្លងអត្ថបទបរាជ័យ៖ {error}",
      infoName: "ឈ្មោះ",
      infoType: "ប្រភេទ",
      infoSize: "ទំហំ",
      infoPages: "ទំព័រ",
      infoWords: "ពាក្យ",
      infoVersion: "កំណែ",
      infoCreated: "បានផ្ទុកឡើង",
      infoUpdated: "រក្សាទុកចុងក្រោយ",
      emptyPage: "រកមិនឃើញអត្ថបទនៅលើទំព័រនេះទេ។",
      loading: "កំពុងផ្ទុក…",
      notFound: "រកមិនឃើញឯកសារនេះទេ។",
      regular: "ធម្មតា",
      semibold: "ដិតបន្តិច",
      boldWeight: "ដិត",
      original: "ច្បាប់ដើម",
      edited: "កែសម្រួល",
      folders: "ថតឯកសារ",
      moveTo: "ផ្លាស់ទីទៅ",
      movedToFolder: "ផ្លាស់ទីឯកសារទៅថតដោយជោគជ័យ",
      genDocs: {
        title: "ឯកសារដែលបានបង្កើត",
        subtitle: "បង្កើតឯកសារថ្មី និងរកឯកសារដែលបានរក្សាទុកពីការសន្ទនា។",
        saved: "បានរក្សាទុក",
        generate: "បង្កើតឯកសារ",
        sectionTitle: "ឯកសារដែលបានរក្សាទុក",
        showing: "កំពុងបង្ហាញ",
        noneShown: "មិនមានឯកសារបង្ហាញទេ",
        searchPlaceholder: "ស្វែងរកឯកសារ",
        allFormats: "ទម្រង់ទាំងអស់",
        newest: "ថ្មីបំផុតមុន",
        oldest: "ចាស់បំផុតមុន",
        empty: "មិនទាន់មានឯកសារបង្កើតនៅឡើយទេ។",
        noMatches: "គ្មានឯកសារត្រូវនឹងការស្វែងរករបស់អ្នកទេ។",
        clearFilters: "សម្អាតតម្រង",
        edit: "កែសម្រួល",
        download: "ទាញយក",
        rename: "ប្តូរឈ្មោះ",
        delete: "លុប",
        deleteConfirm: "លុបឯកសារបង្កើតនេះ?",
        cancel: "បោះបង់",
        loading: "កំពុងផ្ទុក...",
      },
      originalUnavailable: "មិនអាចបង្ហាញឯកសារដើមបានទេ។",
      onePage: "១ ទំព័រ",
      oneFile: "១ ឯកសារ",
      searchPlaceholder: "ស្វែងរកឯកសារ… (ឧ. 1.jpg)",
      statFiles: "ឯកសារ",
      statSize: "ទំហំសរុប",
      statUpdated: "ធ្វើបច្ចុប្បន្នភាពចុងក្រោយ",
      selectAll: "ជ្រើសរើសទាំងអស់",
      selected: "បានជ្រើសរើស {n}",
      deleteSelected: "លុបដែលបានជ្រើសរើស",
      deleteSelectedConfirm: "លុបឯកសារ {n}? សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ។",
      viewGrid: "ក្រឡា",
      viewList: "បញ្ជី",
      sortBy: "តម្រៀប",
      sortNameAsc: "ឈ្មោះ (A–Z)",
      sortNameDesc: "ឈ្មោះ (Z–A)",
      sortNewest: "ថ្មីបំផុតមុន",
      sortOldest: "ចាស់បំផុតមុន",
      sortSize: "ធំបំផុតមុន",
      filter: "តម្រង",
      filterAll: "ឯកសារទាំងអស់",
      filterReady: "រួចរាល់",
      filterProcessing: "កំពុងចម្លង",
      filterFailed: "បរាជ័យ",
      filterImages: "រូបភាព",
      filterPdfs: "PDF",
      showingRange: "បង្ហាញ {from}–{to} នៃ {total}",
      perPage: "{n} / ទំព័រ",
      prevPage: "ទំព័រមុន",
      nextPage: "ទំព័របន្ទាប់",
      uploadFolder: "ផ្ទុកឡើងថតឯកសារ",
      skippedFiles: "បានរំលងឯកសារ {n} ដែលមិនមែនជា PDF ឬរូបភាព។",
      moreActions: "សកម្មភាពផ្សេងទៀត",
      downloadOriginal: "ទាញយកឯកសារដើម",
      retranscribe: "ចម្លងអត្ថបទម្តងទៀត",
      retranscribeConfirm: "ចម្លងអត្ថបទពីឯកសារនេះម្តងទៀត? ការកែសម្រួលរបស់អ្នកនឹងត្រូវជំនួស។",
      noMatches: "គ្មានឯកសារត្រូវនឹងការស្វែងរក ឬតម្រងរបស់អ្នកទេ។",
      toolSelect: "ជ្រើសរើស",
      toolRegion: "កំណត់តំបន់",
      toolText: "អត្ថបទ",
      toolSelectHint: "ចុចលើប្រអប់ ឬប្លុកដើម្បីជ្រើសរើស និងកែអត្ថបទ។",
      toolRegionHint: "អូសលើឯកសារដើមដើម្បីគូសតំបន់ · អូសប្រអប់ដើម្បីផ្លាស់ទី · អូសជ្រុងដើម្បីប្តូរទំហំ",
      toolTextHint: "ចុចលើប្រអប់ដើម្បីកែអត្ថបទ ឬចុចកន្លែងទំនេរលើឯកសារដើមដើម្បីបន្ថែមអត្ថបទនៅទីនោះ។",
      pagesPanel: "ទំព័រ",
      addPage: "បន្ថែមទំព័រ",
      hidePages: "លាក់ទំព័រ",
      showPages: "បង្ហាញទំព័រ",
      fullscreen: "ពេញអេក្រង់",
      exitFullscreen: "ចាកចេញពីពេញអេក្រង់",
      bulletList: "បញ្ជីចំណុច",
      typeTable: "តារាង",
      insert: "បញ្ចូល",
      insertText: "ប្លុកអត្ថបទ",
      insertTable: "តារាង",
      insertRect: "ចតុកោណ",
      insertEllipse: "រាងពងក្រពើ",
      insertLine: "បន្ទាត់",
      paper: "ក្រដាស",
      portrait: "បញ្ឈរ",
      landscape: "ផ្តេក",
      marginMm: "រឹម (mm)",
      pageSettings: "ទំព័រ",
      documentStyle: "រចនាប័ទ្មឯកសារ",
      pageOverflow: "អត្ថបទលើសចុងក្រដាស {size} — សូមបន្ថយទំហំអក្សរ ឬជ្រើសក្រដាសធំជាងនេះ។",
      tableSection: "តារាង",
      rowAbove: "បន្ថែមជួរខាងលើ",
      rowBelow: "បន្ថែមជួរខាងក្រោម",
      colLeft: "បន្ថែមជួរឈរខាងឆ្វេង",
      colRight: "បន្ថែមជួរឈរខាងស្តាំ",
      deleteRow: "លុបជួរ",
      deleteColumn: "លុបជួរឈរ",
      headerRow: "ជួរក្បាលតារាង",
      cellLabel: "ក្រឡា {r}, {c}",
      shapeSection: "រូបរាង",
      shapeRect: "ចតុកោណ",
      shapeEllipse: "រាងពងក្រពើ",
      shapeLine: "បន្ទាត់",
      strokeColour: "ពណ៌បន្ទាត់",
      fillColour: "ពណ៌បំពេញ",
      noFill: "គ្មានពណ៌បំពេញ",
      strokeWidth: "កម្រាស់បន្ទាត់",
      flipLine: "ប្តូរទិសបន្ទាត់",
      deleteShape: "លុបរូបរាង",
      tableNoAi: "ការបកប្រែ និងសរសេរឡើងវិញ មិនទាន់ប្រើបានលើតារាងទេ។",
      folderActions: "សកម្មភាពថតឯកសារ",
      uncertainBanner: "ពាក្យ {n} អាចអានខុស ហើយត្រូវបានគូសពណ៌លឿង។ សូមផ្ទៀងផ្ទាត់ជាមួយឯកសារដើម។",
      uncertainNext: "បន្ទាប់",
      uncertainBlockDone: "ប្លុកនេះបានពិនិត្យរួច",
      uncertainAllDone: "សម្គាល់ថាបានពិនិត្យទាំងអស់",
    },
    message: {
      thinking: "កំពុងគិត…",
      preparing: "កំពុងរៀបចំចម្លើយ…",
      readingDocument: "កំពុងអានអត្ថបទពីឯកសារ…",
      searching: "កំពុងស្វែងរកព័ត៌មាន…",
      analyzingDocument: "កំពុងវិភាគឯកសារ…",
      generating: "កំពុងបង្កើតចម្លើយ…",
      stopped: "បានបញ្ឈប់ការបង្កើតចម្លើយ",
      retry: "ព្យាយាមម្តងទៀត",
      serviceNotice: "សេចក្តីជូនដំណឹង",
      regenerate: "បង្កើតចម្លើយម្តងទៀត",
    },
    suggestions: {
      quickActionsTitle: "សកម្មភាពរហ័ស",
      followUpsTitle: "សំណួរដែលអ្នកអាចសួរបន្ថែម",
      refresh: "បង្កើតសំណួរថ្មី",
      refreshing: "កំពុងបង្កើតសំណួរថ្មី…",
      loading: "កំពុងរៀបចំសំណួរ…",
      failed: "មិនអាចបង្កើតសំណួរបានទេ។",
      tryAgain: "ព្យាយាមម្តងទៀត",
      limitReached: "អ្នកបានបង្កើតសំណួរថ្មីច្រើនដងហើយសម្រាប់ចម្លើយនេះ។",
      translateTo: "បកប្រែជា",
      askQuestion: "សួរ៖ {question}",
      actions: {
        explain_more: "ពន្យល់បន្ថែម",
        summarize: "សង្ខេបចម្លើយ",
        create_table: "បង្កើតតារាង",
        find_sources: "ស្វែងរកប្រភព",
        translate: "បកប្រែ",
        get_examples: "ផ្តល់ឧទាហរណ៍",
        generate_code: "សរសេរកូដ",
        create_quiz: "បង្កើតសំណួរសាកល្បង",
        compare: "ប្រៀបធៀប",
        create_document: "បង្កើតឯកសារ",
        extract_text: "ស្រង់អត្ថបទ",
      },
      languageNames: { km: "ខ្មែរ", en: "អង់គ្លេស", fr: "បារាំង", zh: "ចិន" },
    },
    modes: {
      chat: {
        name: "សន្ទនា និងឯកសារ",
        desc: "សួរជាភាសាខ្មែរ ឬអង់គ្លេស និងវិភាគឯកសារភ្ជាប់",
      },
      translate: {
        name: "បកប្រែខ្មែរ ↔ អង់គ្លេស",
        desc: "បកប្រែអត្ថបទរវាងភាសាខ្មែរ និងអង់គ្លេស",
      },
      search: {
        name: "ស្រាវជ្រាវ",
        desc: "ស្វែងរកព័ត៌មាន និង Directory",
      },
      code: {
        name: "សរសេរកូដ",
        desc: "ជំនួយការសរសេរកូដ និង Debug",
      },
      image: {
        name: "បង្កើត & កែរូបភាព",
        desc: "បង្កើតរូបភាព ឬកែប្រែរូបថត",
      },
    },
    modeMenu: { title: "របៀបសន្ទនា", hint: "ជ្រើសរើសរបៀបដែល Sastra AI ឆ្លើយ" },
    welcome: {
      greeting: "សួស្តី",
      headlineStart: "តោះ! ចាប់ផ្តើមស្វែងរក ចំណេះដឹងពី",
      headlineHighlight: "សាស្ត្រា AI",
      subtitle: "ជំនួយការឆ្លើយសំឡេងជាតិខ្មែរ ដោយបច្ចេកវិទ្យា AI ជំនាន់ថ្មី",
      quickPromptsLabel: "សំណួរគំរូពេញនិយម",
      cards: {
        angkor: {
          badge: "សន្ទនា",
          title: "សន្ទនាជាមួយ AI",
          subtitle: "AI Chat",
          desc: "សួរសំណួរ និងនិយាយជាមួយជំនួយករ AI ភាសាខ្មែរ",
          prompt: "សួស្តី! តើអ្នកអាចជួយខ្ញុំបានអ្វីខ្លះនៅថ្ងៃនេះ?",
        },
        language: {
          badge: "ការបកប្រែ",
          title: "បកប្រែភាសា",
          subtitle: "Khmer Translation",
          desc: "បកប្រែ និងយល់ភាសាខ្មែរ និងភាសាជាតិអន្តរជាតិ",
          prompt: "សូមបកប្រែអត្ថបទខាងក្រោមជាភាសាខ្មែរ និងពន្យល់អត្ថន័យរបស់វា។",
        },
        history: {
          badge: "ព័ត៌មានថ្មីៗ",
          title: "ព័ត៌មានបច្ចុប្បន្ន",
          subtitle: "Real-time News",
          desc: "ទទួលបានព័ត៌មាន និងការប្រកាសថ្មីៗថ្ងៃនេះ",
          prompt: "តើព័ត៌មាន និងការប្រកាសសំខាន់ៗថ្ងៃនេះមានអ្វីខ្លះ?",
        },
        tech: {
          badge: "ឯកសារ",
          title: "បង្កើតឯកសារ",
          subtitle: "Documents & PDF",
          desc: "បង្កើតឯកសារ PDF និង Word ដោយស្វ័យប្រវត្តិ",
          prompt: "សូមជួយខ្ញុំព្រាងឯកសារអាជីពមួយជាភាសាខ្មែរ។",
        },
        economy: {
          badge: "ប្រវត្តិសាស្ត្រ",
          title: "ប្រវត្តិសាស្ត្រខ្មែរ",
          subtitle: "Khmer History",
          desc: "ស្វែងយល់ពីប្រវត្តិសាស្ត្រ និងអរិយធម៌ខ្មែរ",
          prompt: "សូមរៀបរាប់ពីប្រវត្តិសាស្ត្រខ្មែរ និងអរិយធម៌ខ្មែរ តាមសម័យកាលសំខាន់ៗ។",
        },
      },
      pills: {
        popular: {
          label: "មុខងារពេញនិយម",
          prompt: "សូមណែនាំមុខងារ និងគន្លឹះសំខាន់ៗដែលអ្នកប្រើប្រាស់និយមសួរច្រើនជាងគេក្នុង Sastra AI។",
        },
        angkor: {
          label: "សន្ទនាជាមួយ AI",
          prompt: "សួស្តី! តើអ្នកអាចជួយខ្ញុំបានអ្វីខ្លះនៅថ្ងៃនេះ?",
        },
        laws: {
          label: "បកប្រែភាសា",
          prompt: "សូមបកប្រែ និងពន្យល់អត្ថបទខ្មែរទៅជាភាសាអង់គ្លេស។",
        },
        policies: {
          label: "ព័ត៌មានថ្មីៗ",
          prompt: "តើព័ត៌មាន និងការប្រកាសសំខាន់ៗថ្ងៃនេះមានអ្វីខ្លះ?",
        },
        startup: {
          label: "បង្កើតឯកសារ",
          prompt: "សូមជួយខ្ញុំបង្កើតឯកសារ PDF អាជីពមួយ។",
        },
        python: {
          label: "កម្សាន្ត",
          prompt: "សូមរៀបរាប់រឿងកំប្លែង ឬរឿងខ្លីៗដើម្បីកម្សាន្ត។",
        },
      },
    },
    settings: {
      title: "ការកំណត់ប្រព័ន្ធ",
      tabs: {
        profile: "គណនី",
        appearance: "រូបរាង",
        models: "ម៉ាស៊ីន AI",
        shortcuts: "ផ្លូវកាត់",
        logs: "កំណត់ត្រា",
      },
      languageLabel: "ភាសាឆ្លើយតប និងទម្រង់ប្រព័ន្ធ",
      languageDesc: "ជ្រើសរើសភាសាសម្រាប់កម្មវិធី និងការឆ្លើយតបរបស់ AI",
      themeLabel: "ស្បែកពណ៌",
      fontLabel: "ពុម្ពអក្សរខ្មែរ",
      modelLabel: "ម៉ូដែលបញ្ញាសិប្បនិម្មិត (AI Model)",
      close: "បិទ",
      prefs: {
        tabGeneral: "ទូទៅ",
        tabAccount: "គណនី",
        tabPrivacy: "ឯកជនភាព",
        descGeneral: "ភាសា និងសំឡេងអាន",
        descAppearance: "ផ្ទាំងរូបភាព ពន្លឺ និងពុម្ពអក្សរ",
        descModels: "ម៉ូដែល AI ដែលឆ្លើយតបអ្នក",
        descAccount: "ឈ្មោះ និងរូបភាពរបស់អ្នក",
        descPrivacy: "ទិន្នន័យដែលត្រូវបានរក្សាទុក និងរបៀបលុប",
        interfaceLanguage: "ភាសាផ្ទាំងកម្មវិធី",
        interfaceLanguageDesc: "ម៉ឺនុយ ប៊ូតុង និងស្លាក។",
        replyLanguage: "ភាសាចម្លើយ",
        replyLanguageDesc: "ភាសាដែល Sastra AI ប្រើដើម្បីឆ្លើយ។",
        replyAuto: "ស្វ័យប្រវត្តិ",
        replyAutoDesc: "តាមភាសាសាររបស់អ្នក",
        intensity: "ពន្លឺផ្ទាំងរូបភាព",
        intensityDesc: "កម្រិតដែលរូបភាពប្រាសាទបង្ហាញនៅពីក្រោយការសន្ទនា។",
        subtle: "ស្រាល",
        balanced: "មធ្យម",
        vivid: "ច្បាស់",
        wallpaper: "ផ្ទាំងរូបភាព",
        wallpaperDesc: "រូបភាពប្រាសាទនៅពីក្រោយការសន្ទនា។",
        voice: "សំឡេងអាន",
        voiceDesc: "សំឡេងដែលប្រើនៅពេលអ្នកចុចអានចម្លើយ។",
        guestTitle: "អ្នកកំពុងប្រើជាភ្ញៀវ",
        guestBody: "បង្កើតគណនីដើម្បីកំណត់ឈ្មោះ និងរូបភាពផ្ទាល់ខ្លួន ហើយរកឃើញការសន្ទនារបស់អ្នកវិញនៅពេលចូលលើកក្រោយ។",
        localTitle: "ការសន្ទនានៅក្នុងកម្មវិធីរុករកនេះ",
        localBody: "បញ្ជីការសន្ទនារបស់អ្នកត្រូវបានរក្សាទុកនៅក្នុងកម្មវិធីរុករកនេះ ដើម្បីឱ្យអ្នកអាចត្រឡប់មកវិញបាន។",
        clearAll: "លុបការសន្ទនាទាំងអស់",
        confirmClear: "លុបការសន្ទនាទាំងអស់នៅក្នុងកម្មវិធីរុករកនេះ? សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ។",
        confirmYes: "លុបទាំងអស់",
        cancel: "បោះបង់",
        cleared: "បានលុបការសន្ទនាទាំងអស់",
        serverTitle: "នៅលើម៉ាស៊ីនមេ Sastra AI",
        serverBody: "សារដែលអ្នកផ្ញើក៏ត្រូវបានរក្សាទុកនៅលើម៉ាស៊ីនមេផងដែរ ដែលអ្នកគ្រប់គ្រងប្រព័ន្ធ Sastra AI នេះអាចមើលឃើញ។ ឯកសារដែលអ្នកផ្ទុកឡើង អាចមើលឃើញតែដោយអ្នក និងអ្នកគ្រប់គ្រងប៉ុណ្ណោះ។",
        done: "រួចរាល់",
        modelsCloud: "Google Gemini (ពពក)",
        modelsLocal: "នៅលើកុំព្យូទ័រនេះ (Ollama)",
        modelsOtherCloud: "ម៉ូដែលពពកផ្សេងទៀត",
      },
    },
    directory: {
      title: "បញ្ជីឈ្មោះធុរកិច្ច & ស្ថាប័នកម្ពុជា",
      subtitle: "ស្វែងរកធុរកិច្ច ធនាគារ និងស្ថាប័នបច្ចេកវិទ្យាកម្ពុជា",
      searchPlaceholder: "ស្វែងរកឈ្មោះក្រុមហ៊ុន ស្ថាប័ន ឬវិស័យ...",
      allSectors: "គ្រប់វិស័យទាំងអស់",
      noResults: "រកមិនឃើញទិន្នន័យដែលផ្គូផ្គងទេ",
      viewDetails: "មើលព័ត៌មានលម្អិត",
      close: "បិទ",
      askAi: "សួរ AI",
      askAbout: "សួរ Sastra AI អំពី",
      visitWebsite: "ចូលមើលគេហទំព័រ",
    },
    documentsModal: {
      title: "ឯកសារយោង RAG",
      subtitle: "គ្រប់គ្រងឯកសារសម្រាប់ភ្ជាប់ជាមួយសំណួរ AI",
      noDocs: "មិនទាន់មានឯកសារនៅឡើយទេ",
      upload: "ផ្ទុកឡើងឯកសារថ្មី",
      selectForChat: "ជ្រើសរើសសម្រាប់ Chat",
    },
    bookmarksModal: {
      title: "សារដែលបានចំណាំ",
      subtitle: "សារសំខាន់ៗដែលអ្នកបានរក្សាទុក",
      noPins: "មិនទាន់មានសារចំណាំនៅឡើយទេ",
    },
    newsPanel: {
      title: "ព័ត៌មាន",
      subtitle: "ព័ត៌មានកម្ពុជា និងពិភពលោក សង្ខេបដោយ AI",
      searchPlaceholder: "ស្វែងរកព័ត៌មាន…",
      openSearch: "ស្វែងរកព័ត៌មាន",
      closeSearch: "បិទការស្វែងរក",
      refresh: "ផ្ទុកព័ត៌មានឡើងវិញ",
      categoriesLabel: "ប្រភេទព័ត៌មាន",
      allNews: "ព័ត៌មានទាំងអស់",
      languageLabel: "ភាសាចំណងជើង",
      langAll: "គ្រប់ភាសា",
      langKhmer: "ខ្មែរ",
      langEnglish: "អង់គ្លេស",
      clearDate: "លុបតម្រងកាលបរិច្ឆេទ",
      loading: "កំពុងផ្ទុកព័ត៌មាន…",
      empty: "មិនមានព័ត៌មានត្រូវនឹងតម្រងរបស់អ្នកទេ។",
      featured: "ពិសេស",
      readDetails: "អានលម្អិត",
      askAI: "សួរ AI",
      bookmark: "រក្សាទុកព័ត៌មាន",
      removeBookmark: "ដកចេញពីការរក្សាទុក",
      latest: "ព័ត៌មានថ្មីៗ",
      page: "ទំព័រ {page}/{pages}",
      moreSoon: "ព័ត៌មានបន្ថែមនឹងមកដល់ឆាប់ៗ។",
      prevPage: "ទំព័រមុន",
      nextPage: "ទំព័របន្ទាប់",
      pageN: "ទំព័រ {n}",
      filterByDate: "ច្រោះតាមកាលបរិច្ឆេទ",
      trending: "ពេញនិយម",
      updated: "ធ្វើបច្ចុប្បន្នភាព {time} · ផ្ទុកឡើងវិញរៀងរាល់ ១៥ នាទី",
      prevMonth: "ខែមុន",
      nextMonth: "ខែបន្ទាប់",
      clearFilter: "លុបតម្រង",
      today: "ថ្ងៃនេះ",
      back: "ត្រឡប់ទៅព័ត៌មាន",
      aiSummary: "សេចក្តីសង្ខេបដោយ AI",
      generating: "កំពុងអានអត្ថបទ និងសរសេរសេចក្តីសង្ខេប…",
      summaryFailed: "មិនអាចបង្កើតសេចក្តីសង្ខេបបានទេ។",
      readOriginal: "អានអត្ថបទដើម",
      readFull: "អានអត្ថបទពេញ",
      basisExcerpt: "សង្ខេបពីសេចក្តីដកស្រង់របស់អ្នកផ្សាយ ព្រោះមិនអាចបើកអត្ថបទពេញបាន។",
      basisHeadline: "មិនអាចបើកអត្ថបទនេះបានទេ ដូច្នេះមិនមានសេចក្តីសង្ខេបដោយ AI ទេ។",
      loadFailed: "មិនអាចផ្ទុកព័ត៌មានបានទេ។",
      justNow: "មុននេះបន្តិច",
      preparing: "កំពុងរៀបចំអត្ថបទសម្រាប់ការសន្ទនា…",
      askPrompt: "សូមប្រាប់ខ្ញុំបន្ថែមអំពីព័ត៌មាននេះ និងមូលហេតុដែលវាសំខាន់។\n\nចំណងជើង៖ {title}\nប្រភព៖ {source} ({date})\nសេចក្តីសង្ខេប៖ {summary}\nតំណភ្ជាប់៖ {url}",
      keyPoints: "ចំណុចសំខាន់ៗ",
      translation: "ការបកប្រែ",
      basisArticle: "សង្ខេបដោយ AI ពីអត្ថបទពេញនៅលើ {site}។",
      translatedFrom: "បកប្រែពីភាសា{language}។",
      aiCaution: "AI អាចមានកំហុស។ សូមពិនិត្យអត្ថបទដើមសម្រាប់ព័ត៌មានសំខាន់ៗ។",
      showSources: "បង្ហាញប្រភពនៃចំណុចនីមួយៗ",
      hideSources: "លាក់ប្រភព",
      fromArticle: "ដកស្រង់ពីអត្ថបទ",
      unchecked: "ចំណុចខ្លះមិនអាចផ្ទៀងផ្ទាត់ជាមួយអត្ថបទបានទេ ហើយត្រូវបានដកចេញ។ សូមអានអត្ថបទដើមមុននឹងពឹងផ្អែកលើសេចក្តីសង្ខេបនេះ។",
      alsoReported: "ព័ត៌មាននេះក៏ត្រូវបានចុះផ្សាយដោយ",
      askAboutNews: "សួរ AI អំពីព័ត៌មាននេះ",
      readOriginalShort: "អានអត្ថបទដើម",
      share: "ចែករំលែក",
      linkCopied: "បានចម្លងតំណ",
      shareFailed: "មិនអាចចែករំលែកព័ត៌មាននេះបានទេ។",
      fullArticle: "អត្ថបទពេញ",
      openingNote: "នេះជាផ្នែកដំបូងនៃអត្ថបទ។ អត្ថបទពេញមាននៅលើ {source}។",
      continueReading: "អានបន្តនៅលើ {source}",
      noOpening: "មិនមានអត្ថបទនៅទីនេះទេ។ សូមអាននៅលើ {source}។",
      relatedNews: "ព័ត៌មានពាក់ព័ន្ធ",
      viewAll: "មើលទាំងអស់",
      photoCredit: "រូបថត៖ {source}",
      video: "វីដេអូ",
      videoCredit: "វីដេអូ៖ {source}",
      moreVideos: "វីដេអូផ្សេងទៀតពីអត្ថបទ",
      categories: {
        general: "ទូទៅ",
        politics: "នយោបាយ",
        business: "ធុរកិច្ច",
        startups: "ស្ទាតអាប់",
        technology: "បច្ចេកវិទ្យា",
        agriculture: "កសិកម្ម",
        sports: "កីឡា",
        health: "សុខភាព",
        education: "អប់រំ",
        environment: "បរិស្ថាន",
        culture: "វប្បធម៌",
        world: "ពិភពលោក",
        region: "តំបន់",
        government: "រដ្ឋាភិបាល",
      },
      regions: { Cambodia: "កម្ពុជា", World: "ពិភពលោក" },
    },
  },

  // ─────────────────────────────────────────────────────────────
  // 🇬🇧 ENGLISH
  // ─────────────────────────────────────────────────────────────
  en: {
    common: {
      appName: "Sastra AI",
      tagline: "Your Assistant for Digitizing Khmer",
      wisdomQuote: "“Knowledge is Power”",
      wisdomSub: "Bridging ancient wisdom with modern intelligence",
      loading: "Processing...",
      save: "Save",
      cancel: "Cancel",
      close: "Close",
      delete: "Delete",
      clear: "Clear",
      send: "Send message",
      search: "Search",
      copy: "Copy",
      copied: "Copied!",
      share: "Share",
      download: "Download",
      guest: "Guest",
      admin: "Royal Administrator",
      member: "Verified Member",
    },
    nav: {
      home: "Home",
      history: "History",
      documents: "Documents",
      news: "News",
      settings: "Settings",
      newChat: "Chat",
      startNewChat: "New chat",
      collapseSidebar: "Collapse sidebar (Ctrl+B)",
      expandSidebar: "Expand sidebar",
      suggestedTopics: "Suggested Topics",
      noPastConversations: "No past conversations yet",
      recent: "Recent",
      conversationsHint: "Your conversations will appear here.",
      deleteConversation: "Delete conversation",
      today: "Today",
      yesterday: "Yesterday",
      previous7Days: "Previous 7 days",
      previous30Days: "Previous 30 days",
      noConversationsMatch: "No conversations match your search.",
      learning: "Learning",
      clearAll: "Clear All",
    },
    learning: {
      title: "Learning",
      subtitle: "Structured courses, lessons and knowledge from Sastra AI.",
      start: "Start learning",
      comingSoon: "Coming soon",
      lessonsCount: "{n} lessons",
      progress: "{done} of {total} done",
      allMajors: "All majors",
      mapHint: "Click a topic to study it. Use the arrows to open or close a branch. Drag to move, scroll to zoom.",
      expandAll: "Expand all",
      collapseAll: "Collapse all",
      fit: "Fit to screen",
      zoomIn: "Zoom in",
      zoomOut: "Zoom out",
      openBranch: "Open branch: {name}",
      closeBranch: "Close branch: {name}",
      overview: "Overview",
      lessonLoading: "Writing your lesson…",
      lessonSlow: "A new lesson can take a minute or two to write the first time. After that, it opens at once.",
      resizePanel: "Resize the lesson (drag, or use the arrow keys · double-click to reset)",
      lessonFailed: "The lesson couldn't be written right now.",
      retry: "Try again",
      markDone: "Mark as done",
      doneLabel: "Done",
      nextTopic: "Next topic",
      askPlaceholder: "Ask about this lesson…",
      send: "Send",
      you: "You",
      tutor: "Sastra AI",
      closeLesson: "Close lesson",
      loadFailed: "The roadmap couldn't be loaded.",
      lessonFrom: "Saved lesson",
      askSimpler: "Explain it more simply",
      askExample: "Give me another example",
      askQuiz: "Quiz me",
      askRealWorld: "Where is this used in real life?",
      thinking: "Thinking…",
      stop: "Stop",
      searchPlaceholder: "Search lessons, courses, topics…",
      clearSearch: "Clear search",
      continueBadge: "Continue learning",
      startBadge: "Start here",
      continueCta: "Continue learning",
      reviewCta: "Review lessons",
      upNext: "Up next: {name}",
      courseDone: "You've finished every lesson. Review any time.",
      progressPct: "{done} of {total} lessons ({pct}%)",
      allCourses: "All courses",
      allPaths: "All learning paths",
      searchResults: "Courses",
      topicResults: "Lessons and topics",
      searching: "Searching…",
      noResults: "Nothing matches “{q}”.",
      noCourses: "No courses here yet.",
      sortLabel: "Sort",
      sortRecommended: "Recommended",
      sortName: "A–Z",
      sortProgress: "Progress",
      gridView: "Grid view",
      listView: "List view",
      myLearning: "My learning",
      coursesStarted: "Courses in progress",
      lessonsDone: "Lessons completed",
      lessonsLeft: "Lessons remaining",
      overallProgress: "Progress",
      myLearningEmpty: "Start a course and your progress shows up here.",
      recommended: "Recommended for you",
      readyNow: "Ready",
      readyHint: "Already written: opens at once",
      goalTitle: "Learning goal",
      goalText: "Learn {n} lessons this week",
      goalEmpty: "Set a weekly goal to keep a steady pace.",
      goalReached: "Goal reached this week. Well done!",
      setGoal: "Set a goal",
      changeGoal: "Change goal",
      goalPick: "Lessons per week",
      removeGoal: "Remove goal",
      cancel: "Cancel",
      categories: {technology: "Technology & AI", business: "Business", languages: "Languages", science: "Science & Maths", engineering: "Engineering", social: "Social Science", health: "Health", arts: "Arts & Design", agriculture: "Agriculture"},
    },
    codeLab: {
      title: "Code Lab",
      backToLesson: "Back to the lesson",
      backToLearning: "Back to Learning",
      opening: "Opening the Code Lab…",
      notFound: "This project couldn't be opened.",
      projectTitle: "Project name",
      saved: "Saved",
      saving: "Saving…",
      unsaved: "Not saved yet",
      saveFailed: "Couldn't save",
      run: "Run",
      runShortcut: "Run (Ctrl+Enter)",
      stop: "Stop",
      loadingPython: "Loading Python… (the first run takes a moment)",
      running: "Running…",
      finished: "Finished in {s} s",
      failed: "Stopped with an error",
      stopped: "Stopped.",
      timedOut: "Stopped after {s} seconds. Is there a loop that never ends?",
      cantRun: "{name} can't be run. Open a .py, .js or .html file.",
      needsInput: "Your program asked for input. Type it in the Input tab, one line for each input(), then run it again.",
      explorer: "Explorer",
      newFile: "New file",
      newFilePlaceholder: "name.py",
      rename: "Rename",
      deleteFile: "Delete {name}",
      confirmDelete: "Click again to delete",
      badName: "Use letters, numbers, - and _, and end with .py .js .html .css .json .txt .md or .csv",
      nameTaken: "There's already a file called {name}.",
      closeTab: "Close {name}",
      noFileOpen: "Open a file from the Explorer.",
      output: "Output",
      input: "Input",
      preview: "Preview",
      clearOutput: "Clear output",
      expandPanel: "Make the panel bigger",
      shrinkPanel: "Make the panel smaller",
      inputHelp: "Lines your program reads with input(), one per line.",
      noOutput: "Run your code (Ctrl+Enter) to see what it prints.",
      askAboutError: "Ask Sastra AI about this error",
      exercise: "Exercise",
      checkAnswer: "Check my answer",
      checking: "Checking…",
      allPassed: "All {n} checks passed. Well done!",
      somePassed: "{passed} of {total} checks passed",
      showHint: "Show a hint",
      showSolution: "Show the solution",
      hideSolution: "Hide the solution",
      ai: "Sastra AI",
      aiIntro: "Ask about your code: what an error means, why something doesn't work, or how to do something.",
      aiPlaceholder: "Ask about your code…",
      explainError: "Explain the last error",
      send: "Send",
      thinking: "Thinking…",
      aiFailed: "The answer couldn't be written right now.",
      projects: "My projects",
      noProjects: "No other projects yet.",
      deleteProject: "Delete {name}",
      lnCol: "Ln {line}, Col {col}",
      inBrowser: "Runs in your browser",
      closePanel: "Close panel",
      openInLab: "Open in Code Lab",
      practice: "Practise in Code Lab",
      practiceLoading: "Writing an exercise…",
      practiceNone: "No coding exercise for this lesson",
      practiceFailed: "The exercise couldn't be written. Please try again.",
      openFailed: "The Code Lab couldn't open this. Please try again.",
    },
    topics: {
      angkor: {
        title: "About Angkor Wat",
        sub: "Architecture & Royal Heritage",
        prompt: "Please provide a comprehensive historical and architectural overview of Angkor Wat and the ancient Khmer Empire.",
      },
      language: {
        title: "Khmer Language",
        sub: "Grammar, Phrases & Registers",
        prompt: "Please teach essential Khmer polite phrases, daily conversational sentences, and grammatical rules.",
      },
      history: {
        title: "Khmer History",
        sub: "Key Eras of Cambodia",
        prompt: "Please summarize Cambodian history across major periods from Funan and Chenla to the modern era.",
      },
      tech: {
        title: "Technology in Cambodia",
        sub: "Tech Ecosystem & AI",
        prompt: "What is the current state and growth trajectory of Cambodia's tech startups, digital economy, and AI adoption?",
      },
      economy: {
        title: "Cambodia Economy",
        sub: "Bakong & Digital Finance",
        prompt: "Explain Cambodia's economic landscape, key growth drivers, and the impact of the National Bank Bakong digital currency.",
      },
    },
    topbar: {
      directory: "Directory",
      docs: "Documents",
      notifications: "Notifications",
      account: "User Account",
      profile: "User Profile",
      settingsAndModels: "Settings & AI Models",
      adminConsole: "Admin Console",
      signOut: "Sign Out",
      signIn: "Sign In",
      createAccount: "Create an account",
      allSystemsNormal: "All systems operating smoothly at 100% health.",
      docsReferenced: "Documents Referenced",
    },
    docGen: {
      button: "Generate Document",
      title: "Create a New Document",
      subtitle: "Describe what you want and Sastra AI will write a complete document for you.",
      prompt: "Instructions",
      promptPlaceholder: "e.g. Write a market analysis report on AI in Cambodia...",
      format: "Format",
      generate: "Generate Document",
      generating: "Generating...",
      drafting: "Writing your document, please wait...",
      download: "Download",
      again: "Create Another",
      close: "Close",
      error: "Something went wrong. Please try again.",
      examples: "Try an example:",
      example1: "Write a market analysis report on AI in Cambodia",
      example2: "Create a professional project proposal with budget and timeline",
      viewInFiles: "View in My files",
    },
    input: {
      placeholder: "Ask Sastra AI anything…",
      shortcuts: "Enter to send · Shift + Enter for new line · Type / for shortcuts · @ to add a document, news or a lesson",
      shortcutsHelp: "↑ ↓ navigate · Enter select · Esc close",
      attachImages: "Attach images",
      voiceInput: "Voice input",
      stopListening: "Stop listening",
      sendMessage: "Send message (Enter)",
      stopGenerating: "Stop generating",
      clearInput: "Clear input",
      slashTitle: "My files",
      docsFolders: "Your folders: pick a document to summarise",
      docsBack: "Back to folders",
      docsNoFolders: "No folders yet. Upload documents in My files first.",
      docsOpenFiles: "Open My files",
      docsEmptyFolder: "This folder has no documents yet.",
      docsNotReady: "Still transcribing…",
      docsFailed: "Transcription failed",
      docsNoMatch: "Nothing matches “{q}”.",
      summarizeDoc: "Summarise the document “{name}”: its main points, key facts (names, dates, numbers) and what it is for.",
      askingAbout: "Asking about",
      removeDoc: "Remove",
      docsHint: "Type / to pick a document from your folders",
      mentionTitle: "Add to your message",
      mentionDocuments: "Documents",
      mentionDocumentsHint: "Files in your folders",
      mentionNews: "News",
      mentionNewsHint: "Latest stories",
      mentionLearning: "Learning",
      mentionLearningHint: "Lessons from each major",
      mentionLessonReady: "Lesson written",
      mentionNoDocs: "No documents yet.",
      mentionNoNews: "No news yet.",
      mentionLimit: "A message can carry up to {n} items.",
      mentionLoadFailed: "Couldn't load this list.",
      mentionKindDoc: "Document",
      mentionKindNews: "News story",
      mentionKindLesson: "Lesson",
    },
    files: {
      navMyFiles: "Documents",
      title: "My folder",
      subtitle: "Upload PDFs and images — Sastra AI transcribes them into text you can edit.",
      newFolder: "New folder",
      folderNamePlaceholder: "Folder name",
      create: "Create",
      rename: "Rename",
      delete: "Delete",
      deleteFolderConfirm: "Delete this folder and all its files? This can't be undone.",
      deleteFileConfirm: "Delete this file? This can't be undone.",
      cancel: "Cancel",
      noFolders: "Create a folder to start uploading files.",
      emptyFolder: "Drop PDFs or images here, or choose files to upload.",
      upload: "Upload files",
      dropHere: "Drop files to upload",
      acceptedTypes: "PDF, PNG, JPEG or WebP · up to 25 MB · up to 30 pages",
      uploading: "Uploading…",
      uploaded: "Uploaded {n} file(s)",
      processing: "Transcribing…",
      processingPages: "Transcribing page {done} of {total}…",
      ready: "Ready",
      failed: "Failed",
      retry: "Try again",
      open: "Open",
      pagesCount: "{n} pages",
      wordsCount: "{n} words",
      trainingConsent: "Help improve Khmer reading",
      trainingConsentHelp: "Lets Sastra AI use this document and your corrections to test and train its Khmer reading. Off unless you turn it on, and you can turn it off at any time, but a document already used to train a model can't be taken back out of it.",
      trainingConsentFailed: "Couldn't save this choice.",
      filesCount: "{n} files",
      uploadFailed: "Couldn't upload {name}: {reason}",
      unsupported: "{name} isn't a PDF or image.",
      tooBig: "{name} is larger than 25 MB.",
      back: "Back to folder",
      saved: "Saved",
      saving: "Saving…",
      unsaved: "Unsaved changes",
      saveFailed: "Couldn't save — retrying",
      conflict: "This file was changed somewhere else. Reload to see the latest version.",
      reload: "Reload",
      viewOriginal: "Original",
      viewEdited: "Edited",
      viewSide: "Side by side",
      showBoxes: "Show boxes",
      hideBoxes: "Hide boxes",
      export: "Export",
      exportDocx: "Word (.docx)",
      exportPdf: "PDF",
      exportMd: "Markdown",
      exporting: "Preparing download…",
      undo: "Undo",
      redo: "Redo",
      typeTitle: "Title",
      typeHeading: "Heading",
      typeBody: "Body",
      typeCaption: "Caption",
      typeList: "List item",
      bold: "Bold",
      italic: "Italic",
      underline: "Underline",
      textColor: "Text colour",
      highlight: "Highlight",
      textSection: "Text",
      paragraphSection: "Paragraph",
      customColour: "Other colour",
      colourNames: { ink: "Ink", grey: "Grey", gold: "Gold", red: "Red", blue: "Blue", green: "Green", yellow: "Yellow", mint: "Mint", pink: "Pink", sky: "Sky blue" },
      freeLayout: "Free layout",
      freeLayoutOn: "Free layout: move blocks anywhere, like a slide",
      freeLayoutOff: "Back to document layout",
      freeHint: "Drag to move · Double-click to edit text · Arrow keys nudge",
      arrange: "Position & size",
      posX: "X position",
      posY: "Y position",
      boxWidth: "Width",
      boxHeight: "Height",
      alignToPage: "Align to page",
      bringForward: "Bring forward",
      sendBackward: "Send backward",
      duplicate: "Duplicate",
      freeLayoutTip: "Want to move headings, tables and text anywhere on the page, like editing a slide in Canva or PowerPoint? Turn on free layout.",
      freeLayoutWordNote: "PDF keeps this exact position. Word and Markdown list the blocks top to bottom.",
      alignPage: { left: "Align left", center: "Centre horizontally", right: "Align right", top: "Align top", middle: "Centre vertically", bottom: "Align bottom" },
      templates: "Templates",
      templatesIntro: "Start from a ready-made Khmer document, then fill in the dotted blanks.",
      newDocument: "New document",
      templateSearch: "Search templates",
      templateAll: "All",
      useTemplate: "Use this template",
      addTemplatePages: "Add as new pages",
      replaceWithTemplate: "Replace this document",
      templateUndoNote: "Replacing can be undone with Ctrl+Z.",
      templateNone: "No template matches.",
      templatePick: "Choose a template",
      templateCreating: "Creating…",
      shapeImage: "Picture",
      elements: "Elements",
      elementsSearch: "Search elements",
      elementsAll: "All",
      elementsTab: "Elements",
      uploadsTab: "My pictures",
      uploadPicture: "Upload a picture",
      uploadHint: "PNG, JPEG or WebP up to 8 MB: your logo, a signature or a photo. Only you can see your pictures.",
      pictureUploading: "Uploading…",
      uploadsEmpty: "No pictures yet. Upload your institution's logo once and use it in every document.",
      pictureUploadFailed: "The picture couldn't be uploaded.",
      deletePicture: "Delete picture",
      deletePictureConfirm: "Delete “{name}” from your pictures? Documents that use it will show an empty picture.",
      noElements: "Nothing matches “{q}”.",
      pictureSection: "Picture",
      pictureColour: "Colour",
      originalColours: "Original colours",
      opacity: "Opacity",
      behindText: "Behind text",
      border: "Border",
      borderColour: "Border colour",
      replacePicture: "Replace picture",
      replacingHint: "Pick a picture to replace the selected one.",
      cancelReplace: "Cancel",
      insertPicture: "Picture or logo",
      dragHint: "Click to add, or drag onto the page.",
      closeElements: "Close",
      tour: {
        start: "Take the tour",
        next: "Next",
        back: "Back",
        skip: "Skip tour",
        done: "Done",
        stepOf: "{n} of {total}",
        steps: {
          welcome: { title: "Welcome to the document editor", body: "Here's a quick look at the important places. It takes about a minute. Skip it anytime, or use ← → on your keyboard." },
          document: { title: "Your document", body: "Its name, version number and save status. Changes save by themselves, or press Ctrl+S to save right away." },
          view: { title: "Original and text", body: "Show the original scan, your edited text, or both side by side. Turn on Show boxes to see where each line was read." },
          original: { title: "The original scan", body: "Click a box to jump to its text. Use the Region tool to draw, move or resize boxes." },
          tools: { title: "Tools for the scan", body: "Select (V) picks a box or block, Region (R) draws a new box on the scan, and Text (T) adds text where you click." },
          insert: { title: "Insert", body: "Add a text box, a table or a shape: a rectangle, an ellipse or a line." },
          templates: { title: "Templates", body: "Start from a ready-made Khmer document: letters, contracts, certificates, reports and more." },
          elements: { title: "Elements & logos", body: "Add Khmer ornaments, frames, dividers, icons and placeholders, or upload your institution's logo once and use it in every document." },
          freeLayout: { title: "Free layout", body: "Place blocks anywhere on the page, like a slide. Drag to move, pull a corner to resize, double-click to edit the text." },
          undo: { title: "Undo and redo", body: "Made a mistake? Press Ctrl+Z to undo and Ctrl+Y to redo." },
          format: { title: "Text formatting", body: "Select a block of text, then change its type, font, size, bold, colour, highlight, alignment or bullets." },
          ai: { title: "AI writing help", body: "Translate the selected text into Khmer, English, French or Chinese, or let AI rewrite it. You decide whether to accept or reject the result." },
          askAi: { title: "Ask AI about this document", body: "Send this document to the chat and ask questions about what it says." },
          page: { title: "Your page", body: "Click any text to start typing. The selected block is outlined, and the toolbar and design panel change it." },
          panel: { title: "Design panel", body: "Fine-tune the selected block: spacing, indents and colours. You can also change the document style, edit tables and arrange blocks here." },
          paper: { title: "Paper", body: "Choose the paper size (A4, Letter…) and turn the page upright or sideways." },
          export: { title: "Export", body: "Download your document as Word (.docx), PDF, Markdown or plain text." },
          more: { title: "More", body: "Rename, find and replace, focus mode, copy all text and the interface language." },
          pages: { title: "Pages", body: "Move between pages, add a new page and show the page thumbnails." },
          zoom: { title: "Zoom", body: "Zoom in or out, fit the page to the screen, or go full screen." },
          help: { title: "Take the tour again anytime", body: "That's everything! Press this button to see this tour again." },
        },
      },
      templateCreateFailed: "Couldn't create the document.",
      templateApplied: "Template added.",
      templateTooManyPages: "That would go over the page limit.",
      templateNotIncluded: "ID cards, birth certificates, passports, land titles, diplomas and other papers only the authorities issue aren't templates. To digitise one, upload a scan.",
      templatePreviewHint: "Select any template to zoom in and inspect its Khmer typography, layout, and fillable blanks.",
      templateExpandPreview: "Expand preview",
      templateCollapsePreview: "Collapse preview",
      templateClearSearch: "Clear search",
      writtenDocument: "Document",
      tableBorders: "Borders",
      templateCategories: { blank: "Blank", legal: "Legal instruments", office: "Office letters", ceremony: "Ceremonies & community", career: "Jobs & certificates", business: "Business", agreement: "Agreements", heritage: "Heritage texts", publishing: "Publishing" },
      align: "Alignment",
      alignLeft: "Align left",
      alignCenter: "Centre",
      alignRight: "Align right",
      alignJustify: "Justify",
      rewrite: "Rewrite",
      translate: "Translate",
      rewriting: "Rewriting…",
      translating: "Translating…",
      translateTo: "Translate to",
      design: "Design",
      info: "Info",
      type: "Type",
      script: "Script",
      scriptKhmer: "Khmer",
      scriptLatin: "Latin",
      scriptMixed: "Mixed",
      font: "Font",
      weight: "Weight",
      size: "Size",
      lineHeight: "Line height",
      letterSpacing: "Letter spacing",
      spacingAfter: "Space after",
      alignment: "Alignment",
      colour: "Colour",
      none: "None",
      selectBlock: "Select a block of text on the page to style it.",
      addBlock: "Add text block",
      deleteBlock: "Delete block",
      pageOf: "Page {n} of {total}",
      page: "Page {n}",
      zoomIn: "Zoom in",
      zoomOut: "Zoom out",
      zoomFitWidth: "Fit width",
      zoomFitPage: "Fit page",
      zoomActualSize: "Actual size (100%)",
      zoomLevel: "Zoom",
      stillProcessing: "Sastra AI is transcribing this file…",
      failedHere: "Transcription failed: {error}",
      infoName: "Name",
      infoType: "Type",
      infoSize: "Size",
      infoPages: "Pages",
      infoWords: "Words",
      infoVersion: "Version",
      infoCreated: "Uploaded",
      infoUpdated: "Last saved",
      emptyPage: "No text was found on this page.",
      loading: "Loading…",
      notFound: "This file couldn't be found.",
      regular: "Regular",
      semibold: "Semibold",
      boldWeight: "Bold",
      original: "Original",
      edited: "Edited",
      folders: "Folders",
      moveTo: "Move to",
      movedToFolder: "Moved to folder",
      genDocs: {
        title: "Generated documents",
        subtitle: "Create new documents and find the ones saved from chat.",
        saved: "saved",
        generate: "Generate document",
        sectionTitle: "Saved documents",
        showing: "Showing",
        noneShown: "0 shown",
        searchPlaceholder: "Search documents",
        allFormats: "All formats",
        newest: "Newest first",
        oldest: "Oldest first",
        empty: "No generated documents yet.",
        noMatches: "No documents match your search.",
        clearFilters: "Clear filters",
        edit: "Edit",
        download: "Download",
        rename: "Rename",
        delete: "Delete",
        deleteConfirm: "Delete this generated file?",
        cancel: "Cancel",
        loading: "Loading…",
      },
      originalUnavailable: "The original file couldn't be shown.",
      onePage: "1 page",
      oneFile: "1 file",
      searchPlaceholder: "Search files… (e.g. 1.jpg)",
      statFiles: "Files",
      statSize: "Total size",
      statUpdated: "Last updated",
      selectAll: "Select all",
      selected: "{n} selected",
      deleteSelected: "Delete selected",
      deleteSelectedConfirm: "Delete {n} files? This can't be undone.",
      viewGrid: "Grid",
      viewList: "List",
      sortBy: "Sort",
      sortNameAsc: "Name (A–Z)",
      sortNameDesc: "Name (Z–A)",
      sortNewest: "Newest first",
      sortOldest: "Oldest first",
      sortSize: "Largest first",
      filter: "Filter",
      filterAll: "All files",
      filterReady: "Ready",
      filterProcessing: "Transcribing",
      filterFailed: "Failed",
      filterImages: "Images",
      filterPdfs: "PDFs",
      showingRange: "Showing {from}–{to} of {total}",
      perPage: "{n} / page",
      prevPage: "Previous page",
      nextPage: "Next page",
      uploadFolder: "Upload a folder",
      skippedFiles: "Skipped {n} files that aren't PDFs or images.",
      moreActions: "More actions",
      downloadOriginal: "Download original",
      retranscribe: "Transcribe again",
      retranscribeConfirm: "Transcribe this file again? Your edits to it will be replaced.",
      noMatches: "No files match your search or filter.",
      toolSelect: "Select",
      toolRegion: "Region",
      toolText: "Text",
      toolSelectHint: "Click a box or a block to select it and edit its text.",
      toolRegionHint: "Drag on the original to draw a region · drag a box to move it · drag its corner to resize",
      toolTextHint: "Click a box to edit its text, or an empty spot on the original to add text there.",
      pagesPanel: "Pages",
      addPage: "Add page",
      hidePages: "Hide pages",
      showPages: "Show pages",
      fullscreen: "Full screen",
      exitFullscreen: "Exit full screen",
      bulletList: "Bulleted list",
      typeTable: "Table",
      insert: "Insert",
      insertText: "Text block",
      insertTable: "Table",
      insertRect: "Rectangle",
      insertEllipse: "Ellipse",
      insertLine: "Line",
      paper: "Paper",
      portrait: "Portrait",
      landscape: "Landscape",
      marginMm: "Margins (mm)",
      pageSettings: "Page",
      documentStyle: "Document style",
      pageOverflow: "The text runs past the end of the {size} page. Make the text smaller or choose a bigger paper.",
      tableSection: "Table",
      rowAbove: "Add row above",
      rowBelow: "Add row below",
      colLeft: "Add column left",
      colRight: "Add column right",
      deleteRow: "Delete row",
      deleteColumn: "Delete column",
      headerRow: "Header row",
      cellLabel: "Cell {r}, {c}",
      shapeSection: "Shape",
      shapeRect: "Rectangle",
      shapeEllipse: "Ellipse",
      shapeLine: "Line",
      strokeColour: "Line colour",
      fillColour: "Fill",
      noFill: "No fill",
      strokeWidth: "Line width",
      flipLine: "Flip direction",
      deleteShape: "Delete shape",
      tableNoAi: "Translate and Rewrite don't work on tables yet.",
      folderActions: "Folder actions",
      uncertainBanner: "{n} words may be misread and are highlighted in yellow. Check them against the original.",
      uncertainNext: "Next",
      uncertainBlockDone: "This block is checked",
      uncertainAllDone: "Mark all as checked",
    },
    message: {
      thinking: "Thinking…",
      preparing: "Preparing your response…",
      readingDocument: "Reading extracted text…",
      searching: "Searching for information…",
      analyzingDocument: "Analyzing your document…",
      generating: "Generating response…",
      stopped: "Generation stopped",
      retry: "Try again",
      serviceNotice: "Something went wrong",
      regenerate: "Regenerate response",
    },
    suggestions: {
      quickActionsTitle: "Continue with quick actions",
      followUpsTitle: "Suggested follow-up questions",
      refresh: "Refresh",
      refreshing: "Finding new questions…",
      loading: "Preparing questions…",
      failed: "Couldn't suggest questions.",
      tryAgain: "Try again",
      limitReached: "That's all the new questions for this answer.",
      translateTo: "Translate into",
      askQuestion: "Ask: {question}",
      actions: {
        explain_more: "Explain more",
        summarize: "Summarize",
        create_table: "Create a table",
        find_sources: "Find sources",
        translate: "Translate",
        get_examples: "Get examples",
        generate_code: "Generate code",
        create_quiz: "Create a quiz",
        compare: "Compare",
        create_document: "Create document",
        extract_text: "Extract text",
      },
      languageNames: { km: "Khmer", en: "English", fr: "French", zh: "Chinese" },
    },
    modes: {
      chat: {
        name: "Khmer Chat & Documents",
        desc: "Ask in Khmer or English and analyze attached documents",
      },
      translate: {
        name: "Khmer ↔ English",
        desc: "Translate text between Khmer and English",
      },
      search: {
        name: "Search",
        desc: "Factual search across live web and Cambodian ecosystem",
      },
      code: {
        name: "Code",
        desc: "Software engineering, debugging, and code architecture",
      },
      image: {
        name: "Image & Art",
        desc: "Generate culturally rich visuals or edit photos",
      },
    },
    modeMenu: { title: "Conversation mode", hint: "Choose how Sastra AI answers" },
    welcome: {
      greeting: "Hello",
      headlineStart: "Discover Knowledge with",
      headlineHighlight: "Sastra AI",
      subtitle: "Digitize Khmer handwriting, chat with your documents, and catch up on the news",
      quickPromptsLabel: "Popular Prompts",
      cards: {
        angkor: {
          badge: "Chat",
          title: "Chat with AI",
          subtitle: "AI Assistant",
          desc: "Ask questions in Khmer or English",
          prompt: "Hello! What can you help me with today?",
        },
        language: {
          badge: "Translation",
          title: "Language Translation",
          subtitle: "Khmer & World Languages",
          desc: "Translate Khmer and global languages",
          prompt: "Please translate the following text into Khmer and explain its meaning.",
        },
        history: {
          badge: "News",
          title: "Real-time News",
          subtitle: "Today's Headlines",
          desc: "Catch Cambodia and world headlines",
          prompt: "What are the most important news and announcements today?",
        },
        tech: {
          badge: "Documents",
          title: "Create Documents",
          subtitle: "PDF & Word",
          desc: "Export polished PDF and Word files",
          prompt: "Please help me draft a professional document in Khmer.",
        },
        economy: {
          badge: "History",
          title: "Khmer History",
          subtitle: "Civilization & Eras",
          desc: "Explore Cambodia's eras and heritage",
          prompt: "Please describe the history of Cambodia and Khmer civilization across the major eras.",
        },
      },
      pills: {
        popular: {
          label: "Popular Features",
          prompt: "Recommend the most popular questions and capabilities available in Sastra AI.",
        },
        angkor: {
          label: "Khmer Culture",
          prompt: "Tell me about Angkor Wat and traditional Khmer architecture.",
        },
        laws: {
          label: "Khmer Grammar",
          prompt: "Help me review and polish a formal Khmer letter.",
        },
        policies: {
          label: "Cambodia Economy",
          prompt: "Explain Cambodia's digital economy and Bakong payment system.",
        },
        startup: {
          label: "Tech & Startups",
          prompt: "What are the key technology startups and digital trends in Cambodia?",
        },
        python: {
          label: "Entertainment",
          prompt: "Tell me a joke or a short story to entertain me.",
        },
      },
    },
    settings: {
      title: "Settings",
      tabs: {
        profile: "Profile",
        appearance: "Appearance",
        models: "AI Models",
        shortcuts: "Shortcuts",
        logs: "Logs",
      },
      languageLabel: "Response & Interface Language",
      languageDesc: "Select the language for the user interface and AI responses",
      themeLabel: "Theme",
      fontLabel: "Khmer Typography",
      modelLabel: "Artificial Intelligence Model",
      close: "Close",
      prefs: {
        tabGeneral: "General",
        tabAccount: "Account",
        tabPrivacy: "Privacy",
        descGeneral: "Language and read-aloud voice",
        descAppearance: "Wallpaper, brightness and fonts",
        descModels: "Which AI model answers you",
        descAccount: "Your name and picture",
        descPrivacy: "What's stored and how to delete it",
        interfaceLanguage: "Interface language",
        interfaceLanguageDesc: "Menus, buttons and labels.",
        replyLanguage: "Reply language",
        replyLanguageDesc: "The language Sastra AI answers in.",
        replyAuto: "Auto",
        replyAutoDesc: "Same as your message",
        intensity: "Wallpaper brightness",
        intensityDesc: "How strongly the temple artwork shows behind the chat.",
        subtle: "Subtle",
        balanced: "Balanced",
        vivid: "Vivid",
        wallpaper: "Wallpaper",
        wallpaperDesc: "Temple artwork behind the chat.",
        voice: "Read-aloud voice",
        voiceDesc: "The voice used when you press Read aloud on a reply.",
        guestTitle: "You're using a guest session",
        guestBody: "Create an account to set your own name and picture, and to find your conversations again next time you sign in.",
        localTitle: "Conversations in this browser",
        localBody: "Your conversation list is saved in this browser so you can come back to it.",
        clearAll: "Delete all conversations",
        confirmClear: "Delete every conversation in this browser? This can't be undone.",
        confirmYes: "Delete all",
        cancel: "Cancel",
        cleared: "All conversations deleted",
        serverTitle: "On the Sastra AI server",
        serverBody: "Messages you send are also stored on the server, where administrators of this Sastra AI installation can see them. Documents you upload can be seen only by you and administrators.",
        done: "Done",
        modelsCloud: "Google Gemini (cloud)",
        modelsLocal: "On this computer (Ollama)",
        modelsOtherCloud: "Other cloud models",
      },
    },
    directory: {
      title: "Cambodia Tech & Business Directory",
      subtitle: "Explore verified businesses, banks, and technology organizations",
      searchPlaceholder: "Search by company name, sector, or keyword...",
      allSectors: "All Sectors",
      noResults: "No matching directory records found",
      viewDetails: "View Details",
      close: "Close",
      askAi: "Ask AI",
      askAbout: "Ask Sastra AI about",
      visitWebsite: "Visit website",
    },
    documentsModal: {
      title: "RAG Reference Documents",
      subtitle: "Manage uploaded documents for contextual AI reasoning",
      noDocs: "No documents uploaded yet",
      upload: "Upload Document",
      selectForChat: "Select for Chat",
    },
    bookmarksModal: {
      title: "Pinned messages",
      subtitle: "Questions and answers you pinned in chat",
      noPins: "No pinned messages yet",
    },
    newsPanel: {
      title: "News",
      subtitle: "Cambodian and world news, summarized by AI",
      searchPlaceholder: "Search news…",
      openSearch: "Search news",
      closeSearch: "Close search",
      refresh: "Refresh news",
      categoriesLabel: "News categories",
      allNews: "All News",
      languageLabel: "Headline language",
      langAll: "All languages",
      langKhmer: "Khmer",
      langEnglish: "English",
      clearDate: "Clear date filter",
      loading: "Loading news…",
      empty: "No stories match your filters.",
      featured: "Featured",
      readDetails: "Read details",
      askAI: "Ask AI",
      bookmark: "Bookmark story",
      removeBookmark: "Remove bookmark",
      latest: "Latest News",
      page: "Page {page}/{pages}",
      moreSoon: "More news coming soon.",
      prevPage: "Previous page",
      nextPage: "Next page",
      pageN: "Page {n}",
      filterByDate: "Filter by date",
      trending: "Trending",
      updated: "Updated {time} · Refreshes every 15 minutes",
      prevMonth: "Previous month",
      nextMonth: "Next month",
      clearFilter: "Clear filter",
      today: "Today",
      back: "Back to News",
      aiSummary: "AI Summary",
      generating: "Reading the article and writing a summary…",
      summaryFailed: "Could not generate a summary.",
      readOriginal: "Read the original article",
      readFull: "Read full article",
      basisExcerpt: "Summarized from the publisher's excerpt; the full article couldn't be opened.",
      basisHeadline: "This article couldn't be opened, so there's no AI summary.",
      loadFailed: "Could not load news.",
      justNow: "Just now",
      preparing: "Preparing the article for chat…",
      askPrompt: "Tell me more about this news story and why it matters.\n\nHeadline: {title}\nSource: {source} ({date})\nSummary: {summary}\nLink: {url}",
      keyPoints: "Key points",
      translation: "Translation",
      basisArticle: "Summarized by AI from the full article on {site}.",
      translatedFrom: "Translated from {language}.",
      aiCaution: "AI can make mistakes. Check the original article for anything important.",
      showSources: "Show where each point comes from",
      hideSources: "Hide sources",
      fromArticle: "From the article",
      unchecked: "Some points couldn't be matched to the article text and were removed. Read the original before relying on this summary.",
      alsoReported: "Also reported by",
      askAboutNews: "Ask AI about this news",
      readOriginalShort: "Read original",
      share: "Share",
      linkCopied: "Link copied",
      shareFailed: "Couldn't share this story.",
      fullArticle: "Full Article",
      openingNote: "This is the beginning of the article. The full text is on {source}.",
      continueReading: "Continue reading on {source}",
      noOpening: "The article's text isn't available here. Read it on {source}.",
      relatedNews: "Related News",
      viewAll: "View all",
      photoCredit: "Photo: {source}",
      video: "Video",
      videoCredit: "Video: {source}",
      moreVideos: "More videos from the article",
      categories: {
        general: "General",
        politics: "Politics",
        business: "Business",
        startups: "Startups",
        technology: "Technology",
        agriculture: "Agriculture",
        sports: "Sports",
        health: "Health",
        education: "Education",
        environment: "Environment",
        culture: "Culture",
        world: "World",
        region: "Region",
        government: "Government",
      },
      regions: { Cambodia: "Cambodia", World: "World" },
    },
  },

  // ─────────────────────────────────────────────────────────────
  // 🇫🇷 FRANÇAIS (FRENCH)
  // ─────────────────────────────────────────────────────────────
  fr: {
    common: {
      appName: "Sastra AI",
      tagline: "Votre assistant pour numériser le khmer",
      wisdomQuote: "« Le Savoir est une Force »",
      wisdomSub: "Relier la sagesse ancestrale à l'intelligence moderne",
      loading: "Traitement en cours...",
      save: "Enregistrer",
      cancel: "Annuler",
      close: "Fermer",
      delete: "Supprimer",
      clear: "Effacer",
      send: "Envoyer le message",
      search: "Rechercher",
      copy: "Copier",
      copied: "Copié !",
      share: "Partager",
      download: "Télécharger",
      guest: "Invité",
      admin: "Administrateur Royal",
      member: "Membre Vérifié",
    },
    nav: {
      home: "Accueil",
      history: "Historique",
      documents: "Documents",
      news: "Actualités",
      settings: "Paramètres",
      newChat: "Discussion",
      startNewChat: "Nouvelle discussion",
      collapseSidebar: "Réduire la barre latérale (Ctrl+B)",
      expandSidebar: "Agrandir la barre latérale",
      suggestedTopics: "Sujets suggérés",
      noPastConversations: "Aucune discussion précédente",
      recent: "Récents",
      conversationsHint: "Vos discussions apparaîtront ici.",
      deleteConversation: "Supprimer la discussion",
      today: "Aujourd’hui",
      yesterday: "Hier",
      previous7Days: "7 derniers jours",
      previous30Days: "30 derniers jours",
      noConversationsMatch: "Aucune discussion ne correspond à votre recherche.",
      learning: "Apprentissage",
      clearAll: "Tout effacer",
    },
    learning: {
      title: "Apprentissage",
      subtitle: "Cours, leçons et connaissances structurés par Sastra AI.",
      start: "Commencer",
      comingSoon: "Bientôt disponible",
      lessonsCount: "{n} leçons",
      progress: "{done} sur {total} terminées",
      allMajors: "Toutes les filières",
      mapHint: "Cliquez sur un sujet pour l’étudier. Utilisez les flèches pour ouvrir ou fermer une branche. Faites glisser pour déplacer, faites défiler pour zoomer.",
      expandAll: "Tout ouvrir",
      collapseAll: "Tout fermer",
      fit: "Ajuster à l’écran",
      zoomIn: "Zoom avant",
      zoomOut: "Zoom arrière",
      openBranch: "Ouvrir la branche : {name}",
      closeBranch: "Fermer la branche : {name}",
      overview: "Vue d’ensemble",
      lessonLoading: "Rédaction de votre leçon…",
      lessonSlow: "Une nouvelle leçon peut prendre une à deux minutes à rédiger la première fois. Ensuite, elle s'ouvre immédiatement.",
      resizePanel: "Redimensionner la leçon (faites glisser ou utilisez les flèches · double-clic pour réinitialiser)",
      lessonFailed: "La leçon n’a pas pu être rédigée pour le moment.",
      retry: "Réessayer",
      markDone: "Marquer comme terminée",
      doneLabel: "Terminée",
      nextTopic: "Sujet suivant",
      askPlaceholder: "Posez une question sur cette leçon…",
      send: "Envoyer",
      you: "Vous",
      tutor: "Sastra AI",
      closeLesson: "Fermer la leçon",
      loadFailed: "La feuille de route n’a pas pu être chargée.",
      lessonFrom: "Leçon enregistrée",
      askSimpler: "Explique plus simplement",
      askExample: "Donne-moi un autre exemple",
      askQuiz: "Interroge-moi",
      askRealWorld: "Où l’utilise-t-on dans la vraie vie ?",
      thinking: "Réflexion…",
      stop: "Arrêter",
      searchPlaceholder: "Rechercher des leçons, cours, sujets…",
      clearSearch: "Effacer la recherche",
      continueBadge: "Reprendre",
      startBadge: "Commencer ici",
      continueCta: "Continuer",
      reviewCta: "Revoir les leçons",
      upNext: "Ensuite : {name}",
      courseDone: "Vous avez terminé toutes les leçons. Révisez quand vous voulez.",
      progressPct: "{done} sur {total} leçons ({pct} %)",
      allCourses: "Tous les cours",
      allPaths: "Tous les parcours",
      searchResults: "Cours",
      topicResults: "Leçons et sujets",
      searching: "Recherche…",
      noResults: "Aucun résultat pour « {q} ».",
      noCourses: "Aucun cours ici pour l'instant.",
      sortLabel: "Trier",
      sortRecommended: "Recommandé",
      sortName: "A–Z",
      sortProgress: "Progression",
      gridView: "Vue en grille",
      listView: "Vue en liste",
      myLearning: "Mon apprentissage",
      coursesStarted: "Cours commencés",
      lessonsDone: "Leçons terminées",
      lessonsLeft: "Leçons restantes",
      overallProgress: "Progression",
      myLearningEmpty: "Commencez un cours et votre progression s'affichera ici.",
      recommended: "Recommandé pour vous",
      readyNow: "Prête",
      readyHint: "Déjà rédigée : s'ouvre tout de suite",
      goalTitle: "Objectif d'apprentissage",
      goalText: "Apprendre {n} leçons cette semaine",
      goalEmpty: "Fixez un objectif hebdomadaire pour garder le rythme.",
      goalReached: "Objectif atteint cette semaine. Bravo !",
      setGoal: "Fixer un objectif",
      changeGoal: "Modifier l'objectif",
      goalPick: "Leçons par semaine",
      removeGoal: "Supprimer l'objectif",
      cancel: "Annuler",
      categories: {technology: "Technologie et IA", business: "Commerce", languages: "Langues", science: "Sciences et maths", engineering: "Ingénierie", social: "Sciences sociales", health: "Santé", arts: "Arts et design", agriculture: "Agriculture"},
    },
    codeLab: {
      title: "Code Lab",
      backToLesson: "Retour à la leçon",
      backToLearning: "Retour à l'apprentissage",
      opening: "Ouverture du Code Lab…",
      notFound: "Ce projet n'a pas pu être ouvert.",
      projectTitle: "Nom du projet",
      saved: "Enregistré",
      saving: "Enregistrement…",
      unsaved: "Pas encore enregistré",
      saveFailed: "Échec de l'enregistrement",
      run: "Exécuter",
      runShortcut: "Exécuter (Ctrl+Entrée)",
      stop: "Arrêter",
      loadingPython: "Chargement de Python… (la première exécution prend un moment)",
      running: "Exécution…",
      finished: "Terminé en {s} s",
      failed: "Arrêté sur une erreur",
      stopped: "Arrêté.",
      timedOut: "Arrêté après {s} secondes. Y a-t-il une boucle sans fin ?",
      cantRun: "{name} ne peut pas être exécuté. Ouvrez un fichier .py, .js ou .html.",
      needsInput: "Votre programme attend une saisie. Tapez-la dans l'onglet Entrée, une ligne par input(), puis relancez-le.",
      explorer: "Explorateur",
      newFile: "Nouveau fichier",
      newFilePlaceholder: "nom.py",
      rename: "Renommer",
      deleteFile: "Supprimer {name}",
      confirmDelete: "Cliquez encore pour supprimer",
      badName: "Utilisez des lettres, des chiffres, - et _, et terminez par .py .js .html .css .json .txt .md ou .csv",
      nameTaken: "Un fichier nommé {name} existe déjà.",
      closeTab: "Fermer {name}",
      noFileOpen: "Ouvrez un fichier depuis l'explorateur.",
      output: "Sortie",
      input: "Entrée",
      preview: "Aperçu",
      clearOutput: "Effacer la sortie",
      expandPanel: "Agrandir le panneau",
      shrinkPanel: "Réduire le panneau",
      inputHelp: "Les lignes que votre programme lit avec input(), une par ligne.",
      noOutput: "Exécutez votre code (Ctrl+Entrée) pour voir ce qu'il affiche.",
      askAboutError: "Demander à Sastra AI à propos de cette erreur",
      exercise: "Exercice",
      checkAnswer: "Vérifier ma réponse",
      checking: "Vérification…",
      allPassed: "Les {n} vérifications sont réussies. Bravo !",
      somePassed: "{passed} vérifications réussies sur {total}",
      showHint: "Afficher un indice",
      showSolution: "Afficher la solution",
      hideSolution: "Masquer la solution",
      ai: "Sastra AI",
      aiIntro: "Posez une question sur votre code : ce que veut dire une erreur, pourquoi quelque chose ne marche pas, ou comment faire quelque chose.",
      aiPlaceholder: "Une question sur votre code…",
      explainError: "Expliquer la dernière erreur",
      send: "Envoyer",
      thinking: "Réflexion…",
      aiFailed: "La réponse n'a pas pu être rédigée pour l'instant.",
      projects: "Mes projets",
      noProjects: "Pas encore d'autres projets.",
      deleteProject: "Supprimer {name}",
      lnCol: "Ligne {line}, col. {col}",
      inBrowser: "S'exécute dans votre navigateur",
      closePanel: "Fermer le panneau",
      openInLab: "Ouvrir dans le Code Lab",
      practice: "S'entraîner dans le Code Lab",
      practiceLoading: "Rédaction d'un exercice…",
      practiceNone: "Pas d'exercice de code pour cette leçon",
      practiceFailed: "L'exercice n'a pas pu être rédigé. Réessayez.",
      openFailed: "Le Code Lab n'a pas pu l'ouvrir. Réessayez.",
    },
    topics: {
      angkor: {
        title: "À propos d'Angkor Vat",
        sub: "Architecture et patrimoine royal",
        prompt: "Veuillez fournir un aperçu historique et architectural complet d'Angkor Vat et de l'ancien Empire khmer.",
      },
      language: {
        title: "Langue khmère",
        sub: "Grammaire, phrases et politesse",
        prompt: "Veuillez enseigner les formules de politesse essentielles, les expressions usuelles et les règles de grammaire khmère.",
      },
      history: {
        title: "Histoire du Cambodge",
        sub: "Grandes époques historiques",
        prompt: "Veuillez résumer l'histoire du Cambodge à travers ses grandes époques, du Fou-nan et Chenla jusqu'à l'ère contemporaine.",
      },
      tech: {
        title: "Technologie au Cambodge",
        sub: "Écosystème technologique et IA",
        prompt: "Quelle est la situation actuelle et la trajectoire de croissance des startups technologiques et de l'IA au Cambodge ?",
      },
      economy: {
        title: "Économie du Cambodge",
        sub: "Système Bakong et finance digitale",
        prompt: "Expliquez le paysage économique du Cambodge, ses moteurs de croissance et l'impact de la monnaie numérique Bakong.",
      },
    },
    topbar: {
      directory: "Annuaire",
      docs: "Documents",
      notifications: "Notifications",
      account: "Compte utilisateur",
      profile: "Profil utilisateur",
      settingsAndModels: "Paramètres et Modèles IA",
      adminConsole: "Console d'administration",
      signOut: "Se déconnecter",
      signIn: "Se connecter",
      createAccount: "Créer un compte",
      allSystemsNormal: "Tous les systèmes fonctionnent de manière optimale à 100%.",
      docsReferenced: "Documents référencés",
    },
    docGen: {
      button: "Créer un document",
      title: "Créer un nouveau document",
      subtitle: "Décrivez ce que vous souhaitez et Sastra AI rédigera un document complet pour vous.",
      prompt: "Instructions",
      promptPlaceholder: "ex. Rédigez un rapport d'analyse du marché de l'IA au Cambodge...",
      format: "Format",
      generate: "Générer le document",
      generating: "Génération...",
      drafting: "Rédaction de votre document, veuillez patienter...",
      download: "Télécharger",
      again: "Créer un autre",
      close: "Fermer",
      error: "Une erreur est survenue. Veuillez réessayer.",
      examples: "Essayez un exemple :",
      example1: "Rédigez un rapport d'analyse du marché de l'IA au Cambodge",
      example2: "Créez une proposition de projet avec budget et calendrier",
      viewInFiles: "Voir dans mes fichiers",
    },
    input: {
      placeholder: "Demandez n'importe quoi à Sastra AI…",
      shortcuts: "Entrée pour envoyer · Maj + Entrée pour un saut de ligne · Tapez / pour les raccourcis · @ pour joindre un document, une actualité ou une leçon",
      shortcutsHelp: "↑ ↓ naviguer · Entrée sélectionner · Échap fermer",
      attachImages: "Joindre des images",
      voiceInput: "Saisie vocale",
      stopListening: "Arrêter l'écoute",
      sendMessage: "Envoyer le message (Entrée)",
      stopGenerating: "Arrêter la génération",
      clearInput: "Effacer la saisie",
      slashTitle: "Mes fichiers",
      docsFolders: "Vos dossiers : choisissez un document à résumer",
      docsBack: "Retour aux dossiers",
      docsNoFolders: "Aucun dossier pour l'instant. Importez d'abord des documents dans Mes fichiers.",
      docsOpenFiles: "Ouvrir Mes fichiers",
      docsEmptyFolder: "Ce dossier ne contient encore aucun document.",
      docsNotReady: "Transcription en cours…",
      docsFailed: "Échec de la transcription",
      docsNoMatch: "Aucun résultat pour « {q} ».",
      summarizeDoc: "Résume le document « {name} » : ses points principaux, les informations clés (noms, dates, chiffres) et son objet.",
      askingAbout: "Question sur",
      removeDoc: "Retirer",
      docsHint: "Tapez / pour choisir un document dans vos dossiers",
      mentionTitle: "Ajouter à votre message",
      mentionDocuments: "Documents",
      mentionDocumentsHint: "Fichiers de vos dossiers",
      mentionNews: "Actualités",
      mentionNewsHint: "Derniers articles",
      mentionLearning: "Apprentissage",
      mentionLearningHint: "Les leçons de chaque filière",
      mentionLessonReady: "Leçon rédigée",
      mentionNoDocs: "Aucun document pour l’instant.",
      mentionNoNews: "Aucune actualité pour l’instant.",
      mentionLimit: "Un message peut contenir jusqu’à {n} éléments.",
      mentionLoadFailed: "Impossible de charger cette liste.",
      mentionKindDoc: "Document",
      mentionKindNews: "Article",
      mentionKindLesson: "Leçon",
    },
    files: {
      navMyFiles: "Document",
      title: "Mon dossier",
      subtitle: "Importez des PDF et des images — Sastra AI les transcrit en texte modifiable.",
      newFolder: "Nouveau dossier",
      folderNamePlaceholder: "Nom du dossier",
      create: "Créer",
      rename: "Renommer",
      delete: "Supprimer",
      deleteFolderConfirm: "Supprimer ce dossier et tous ses fichiers ? Cette action est irréversible.",
      deleteFileConfirm: "Supprimer ce fichier ? Cette action est irréversible.",
      cancel: "Annuler",
      noFolders: "Créez un dossier pour commencer à importer des fichiers.",
      emptyFolder: "Déposez des PDF ou des images ici, ou choisissez des fichiers à importer.",
      upload: "Importer des fichiers",
      dropHere: "Déposez les fichiers pour les importer",
      acceptedTypes: "PDF, PNG, JPEG ou WebP · 25 Mo max · 30 pages max",
      uploading: "Importation…",
      uploaded: "{n} fichier(s) importé(s)",
      processing: "Transcription…",
      processingPages: "Transcription de la page {done} sur {total}…",
      ready: "Prêt",
      failed: "Échec",
      retry: "Réessayer",
      open: "Ouvrir",
      pagesCount: "{n} pages",
      wordsCount: "{n} mots",
      trainingConsent: "Aider à améliorer la lecture du khmer",
      trainingConsentHelp: "Autorise Sastra AI à utiliser ce document et vos corrections pour tester et entraîner sa lecture du khmer. Désactivé par défaut, vous pouvez le désactiver à tout moment, mais un document déjà utilisé pour entraîner un modèle ne peut pas en être retiré.",
      trainingConsentFailed: "Impossible d'enregistrer ce choix.",
      filesCount: "{n} fichiers",
      uploadFailed: "Impossible d'importer {name} : {reason}",
      unsupported: "{name} n'est ni un PDF ni une image.",
      tooBig: "{name} dépasse 25 Mo.",
      back: "Retour au dossier",
      saved: "Enregistré",
      saving: "Enregistrement…",
      unsaved: "Modifications non enregistrées",
      saveFailed: "Échec de l'enregistrement — nouvelle tentative",
      conflict: "Ce fichier a été modifié ailleurs. Rechargez pour voir la dernière version.",
      reload: "Recharger",
      viewOriginal: "Original",
      viewEdited: "Modifié",
      viewSide: "Côte à côte",
      showBoxes: "Afficher les cadres",
      hideBoxes: "Masquer les cadres",
      export: "Exporter",
      exportDocx: "Word (.docx)",
      exportPdf: "PDF",
      exportMd: "Markdown",
      exporting: "Préparation du téléchargement…",
      undo: "Annuler",
      redo: "Rétablir",
      typeTitle: "Titre",
      typeHeading: "Intertitre",
      typeBody: "Corps",
      typeCaption: "Légende",
      typeList: "Élément de liste",
      bold: "Gras",
      italic: "Italique",
      underline: "Souligné",
      textColor: "Couleur du texte",
      highlight: "Surlignage",
      textSection: "Texte",
      paragraphSection: "Paragraphe",
      customColour: "Autre couleur",
      colourNames: { ink: "Encre", grey: "Gris", gold: "Or", red: "Rouge", blue: "Bleu", green: "Vert", yellow: "Jaune", mint: "Menthe", pink: "Rose", sky: "Bleu ciel" },
      freeLayout: "Mise en page libre",
      freeLayoutOn: "Mise en page libre : déplacez les blocs n'importe où, comme une diapositive",
      freeLayoutOff: "Revenir à la mise en page du document",
      freeHint: "Glisser pour déplacer · Double-clic pour modifier le texte · Flèches pour ajuster",
      arrange: "Position et taille",
      posX: "Position X",
      posY: "Position Y",
      boxWidth: "Largeur",
      boxHeight: "Hauteur",
      alignToPage: "Aligner sur la page",
      bringForward: "Avancer",
      sendBackward: "Reculer",
      duplicate: "Dupliquer",
      freeLayoutTip: "Envie de placer titres, tableaux et texte n'importe où sur la page, comme une diapositive dans Canva ou PowerPoint ? Activez la mise en page libre.",
      freeLayoutWordNote: "Le PDF garde cette position exacte. Word et Markdown listent les blocs de haut en bas.",
      alignPage: { left: "Aligner à gauche", center: "Centrer horizontalement", right: "Aligner à droite", top: "Aligner en haut", middle: "Centrer verticalement", bottom: "Aligner en bas" },
      templates: "Modèles",
      templatesIntro: "Partez d'un document khmer prêt à l'emploi, puis remplissez les pointillés.",
      newDocument: "Nouveau document",
      templateSearch: "Rechercher un modèle",
      templateAll: "Tous",
      useTemplate: "Utiliser ce modèle",
      addTemplatePages: "Ajouter comme nouvelles pages",
      replaceWithTemplate: "Remplacer ce document",
      templateUndoNote: "Le remplacement s'annule avec Ctrl+Z.",
      templateNone: "Aucun modèle ne correspond.",
      templatePick: "Choisissez un modèle",
      templateCreating: "Création…",
      shapeImage: "Image",
      elements: "Éléments",
      elementsSearch: "Rechercher des éléments",
      elementsAll: "Tous",
      elementsTab: "Éléments",
      uploadsTab: "Mes images",
      uploadPicture: "Importer une image",
      uploadHint: "PNG, JPEG ou WebP jusqu’à 8 Mo : votre logo, une signature ou une photo. Vous seul voyez vos images.",
      pictureUploading: "Importation…",
      uploadsEmpty: "Aucune image pour l’instant. Importez une fois le logo de votre institution et utilisez-le dans tous vos documents.",
      pictureUploadFailed: "L’image n’a pas pu être importée.",
      deletePicture: "Supprimer l’image",
      deletePictureConfirm: "Supprimer « {name} » de vos images ? Les documents qui l’utilisent afficheront une image vide.",
      noElements: "Rien ne correspond à « {q} ».",
      pictureSection: "Image",
      pictureColour: "Couleur",
      originalColours: "Couleurs d’origine",
      opacity: "Opacité",
      behindText: "Derrière le texte",
      border: "Bordure",
      borderColour: "Couleur de bordure",
      replacePicture: "Remplacer l’image",
      replacingHint: "Choisissez une image pour remplacer celle sélectionnée.",
      cancelReplace: "Annuler",
      insertPicture: "Image ou logo",
      dragHint: "Cliquez pour ajouter, ou faites glisser sur la page.",
      closeElements: "Fermer",
      tour: {
        start: "Visite guidée",
        next: "Suivant",
        back: "Retour",
        skip: "Passer la visite",
        done: "Terminé",
        stepOf: "{n} sur {total}",
        steps: {
          welcome: { title: "Bienvenue dans l'éditeur de documents", body: "Voici un aperçu rapide des endroits importants. Cela prend environ une minute. Passez à tout moment, ou utilisez ← → au clavier." },
          document: { title: "Votre document", body: "Son nom, son numéro de version et l'état de l'enregistrement. Les modifications s'enregistrent toutes seules, ou appuyez sur Ctrl+S pour enregistrer tout de suite." },
          view: { title: "Original et texte", body: "Affichez le scan original, votre texte modifié, ou les deux côte à côte. Activez « Afficher les cadres » pour voir où chaque ligne a été lue." },
          original: { title: "Le scan original", body: "Cliquez sur un cadre pour aller à son texte. L'outil Zone permet de dessiner, déplacer ou redimensionner les cadres." },
          tools: { title: "Outils pour le scan", body: "Sélection (V) choisit un cadre ou un bloc, Zone (R) dessine un nouveau cadre sur le scan, et Texte (T) ajoute du texte là où vous cliquez." },
          insert: { title: "Insérer", body: "Ajoutez une zone de texte, un tableau ou une forme : rectangle, ellipse ou ligne." },
          templates: { title: "Modèles", body: "Partez d'un document khmer prêt à l'emploi : lettres, contrats, certificats, rapports et plus encore." },
          elements: { title: "Éléments et logos", body: "Ajoutez des ornements khmers, des cadres, des séparateurs, des icônes et des emplacements, ou importez une fois le logo de votre institution pour l’utiliser dans tous vos documents." },
          freeLayout: { title: "Mise en page libre", body: "Placez les blocs n'importe où sur la page, comme une diapositive. Faites glisser pour déplacer, tirez un coin pour redimensionner, double-cliquez pour modifier le texte." },
          undo: { title: "Annuler et rétablir", body: "Une erreur ? Appuyez sur Ctrl+Z pour annuler et sur Ctrl+Y pour rétablir." },
          format: { title: "Mise en forme du texte", body: "Sélectionnez un bloc de texte, puis changez son type, sa police, sa taille, le gras, la couleur, le surlignage, l'alignement ou les puces." },
          ai: { title: "Aide à l'écriture par IA", body: "Traduisez le texte sélectionné en khmer, anglais, français ou chinois, ou laissez l'IA le réécrire. Vous décidez d'accepter ou de refuser le résultat." },
          askAi: { title: "Interroger l'IA sur ce document", body: "Envoyez ce document dans le chat et posez des questions sur son contenu." },
          page: { title: "Votre page", body: "Cliquez sur n'importe quel texte pour commencer à écrire. Le bloc sélectionné est encadré, et la barre d'outils et le panneau de mise en forme le modifient." },
          panel: { title: "Panneau de mise en forme", body: "Ajustez le bloc sélectionné : espacements, retraits et couleurs. Vous pouvez aussi changer le style du document, modifier les tableaux et disposer les blocs ici." },
          paper: { title: "Papier", body: "Choisissez le format du papier (A4, Letter…) et orientez la page en portrait ou en paysage." },
          export: { title: "Exporter", body: "Téléchargez votre document en Word (.docx), PDF, Markdown ou texte brut." },
          more: { title: "Plus", body: "Renommer, rechercher et remplacer, mode concentration, copier tout le texte et la langue de l'interface." },
          pages: { title: "Pages", body: "Passez d'une page à l'autre, ajoutez une page et affichez les miniatures des pages." },
          zoom: { title: "Zoom", body: "Zoomez ou dézoomez, ajustez la page à l'écran ou passez en plein écran." },
          help: { title: "Revoir la visite à tout moment", body: "C'est tout ! Appuyez sur ce bouton pour revoir cette visite." },
        },
      },
      templateCreateFailed: "Impossible de créer le document.",
      templateApplied: "Modèle ajouté.",
      templateTooManyPages: "Cela dépasserait le nombre maximal de pages.",
      templateNotIncluded: "Les cartes d'identité, actes de naissance, passeports, titres fonciers, diplômes et autres papiers délivrés uniquement par les autorités ne sont pas des modèles. Pour en numériser un, importez un scan.",
      templatePreviewHint: "Sélectionnez un modèle pour zoomer et inspecter la typographie khmère, la mise en page et les champs à remplir.",
      templateExpandPreview: "Agrandir l'aperçu",
      templateCollapsePreview: "Réduire l'aperçu",
      templateClearSearch: "Effacer la recherche",
      writtenDocument: "Document",
      tableBorders: "Bordures",
      templateCategories: { blank: "Vierge", legal: "Textes juridiques", office: "Courriers administratifs", ceremony: "Cérémonies et communauté", career: "Emploi et certificats", business: "Commerce", agreement: "Contrats", heritage: "Textes anciens", publishing: "Édition" },
      align: "Alignement",
      alignLeft: "Aligner à gauche",
      alignCenter: "Centrer",
      alignRight: "Aligner à droite",
      alignJustify: "Justifier",
      rewrite: "Réécrire",
      translate: "Traduire",
      rewriting: "Réécriture…",
      translating: "Traduction…",
      translateTo: "Traduire en",
      design: "Mise en forme",
      info: "Infos",
      type: "Type",
      script: "Écriture",
      scriptKhmer: "Khmer",
      scriptLatin: "Latin",
      scriptMixed: "Mixte",
      font: "Police",
      weight: "Graisse",
      size: "Taille",
      lineHeight: "Interligne",
      letterSpacing: "Espacement des lettres",
      spacingAfter: "Espace après",
      alignment: "Alignement",
      colour: "Couleur",
      none: "Aucune",
      selectBlock: "Sélectionnez un bloc de texte sur la page pour le mettre en forme.",
      addBlock: "Ajouter un bloc de texte",
      deleteBlock: "Supprimer le bloc",
      pageOf: "Page {n} sur {total}",
      page: "Page {n}",
      zoomIn: "Zoom avant",
      zoomOut: "Zoom arrière",
      zoomFitWidth: "Ajuster à la largeur",
      zoomFitPage: "Ajuster à la page",
      zoomActualSize: "Taille réelle (100 %)",
      zoomLevel: "Zoom",
      stillProcessing: "Sastra AI transcrit ce fichier…",
      failedHere: "La transcription a échoué : {error}",
      infoName: "Nom",
      infoType: "Type",
      infoSize: "Taille",
      infoPages: "Pages",
      infoWords: "Mots",
      infoVersion: "Version",
      infoCreated: "Importé",
      infoUpdated: "Dernier enregistrement",
      emptyPage: "Aucun texte trouvé sur cette page.",
      loading: "Chargement…",
      notFound: "Ce fichier est introuvable.",
      regular: "Normal",
      semibold: "Demi-gras",
      boldWeight: "Gras",
      original: "Original",
      edited: "Modifié",
      folders: "Dossiers",
      moveTo: "Déplacer vers",
      movedToFolder: "Déplacé dans le dossier",
      genDocs: {
        title: "Documents générés",
        subtitle: "Créez de nouveaux documents et retrouvez ceux enregistrés depuis le chat.",
        saved: "enregistrés",
        generate: "Générer un document",
        sectionTitle: "Documents enregistrés",
        showing: "Affichage de",
        noneShown: "0 affiché",
        searchPlaceholder: "Rechercher des documents",
        allFormats: "Tous les formats",
        newest: "Plus récents d'abord",
        oldest: "Plus anciens d'abord",
        empty: "Aucun document généré pour l'instant.",
        noMatches: "Aucun document ne correspond à votre recherche.",
        clearFilters: "Effacer les filtres",
        edit: "Modifier",
        download: "Télécharger",
        rename: "Renommer",
        delete: "Supprimer",
        deleteConfirm: "Supprimer ce fichier généré ?",
        cancel: "Annuler",
        loading: "Chargement…",
      },
      originalUnavailable: "Impossible d'afficher le fichier original.",
      onePage: "1 page",
      oneFile: "1 fichier",
      searchPlaceholder: "Rechercher des fichiers… (ex. 1.jpg)",
      statFiles: "Fichiers",
      statSize: "Taille totale",
      statUpdated: "Dernière mise à jour",
      selectAll: "Tout sélectionner",
      selected: "{n} sélectionné(s)",
      deleteSelected: "Supprimer la sélection",
      deleteSelectedConfirm: "Supprimer {n} fichiers ? Cette action est irréversible.",
      viewGrid: "Grille",
      viewList: "Liste",
      sortBy: "Trier",
      sortNameAsc: "Nom (A–Z)",
      sortNameDesc: "Nom (Z–A)",
      sortNewest: "Plus récents",
      sortOldest: "Plus anciens",
      sortSize: "Plus volumineux",
      filter: "Filtrer",
      filterAll: "Tous les fichiers",
      filterReady: "Prêts",
      filterProcessing: "En transcription",
      filterFailed: "Échecs",
      filterImages: "Images",
      filterPdfs: "PDF",
      showingRange: "{from}–{to} sur {total}",
      perPage: "{n} / page",
      prevPage: "Page précédente",
      nextPage: "Page suivante",
      uploadFolder: "Importer un dossier",
      skippedFiles: "{n} fichiers ignorés (ni PDF ni image).",
      moreActions: "Plus d'actions",
      downloadOriginal: "Télécharger l'original",
      retranscribe: "Transcrire à nouveau",
      retranscribeConfirm: "Transcrire ce fichier à nouveau ? Vos modifications seront remplacées.",
      noMatches: "Aucun fichier ne correspond à votre recherche ou filtre.",
      toolSelect: "Sélection",
      toolRegion: "Zone",
      toolText: "Texte",
      toolSelectHint: "Cliquez sur un cadre ou un bloc pour le sélectionner et modifier son texte.",
      toolRegionHint: "Glissez sur l'original pour tracer une zone · glissez un cadre pour le déplacer · glissez son coin pour le redimensionner",
      toolTextHint: "Cliquez sur un cadre pour modifier son texte, ou sur un espace vide de l'original pour y ajouter du texte.",
      pagesPanel: "Pages",
      addPage: "Ajouter une page",
      hidePages: "Masquer les pages",
      showPages: "Afficher les pages",
      fullscreen: "Plein écran",
      exitFullscreen: "Quitter le plein écran",
      bulletList: "Liste à puces",
      typeTable: "Tableau",
      insert: "Insérer",
      insertText: "Bloc de texte",
      insertTable: "Tableau",
      insertRect: "Rectangle",
      insertEllipse: "Ellipse",
      insertLine: "Ligne",
      paper: "Papier",
      portrait: "Portrait",
      landscape: "Paysage",
      marginMm: "Marges (mm)",
      pageSettings: "Page",
      documentStyle: "Style du document",
      pageOverflow: "Le texte dépasse la fin de la page {size}. Réduisez le texte ou choisissez un papier plus grand.",
      tableSection: "Tableau",
      rowAbove: "Ligne au-dessus",
      rowBelow: "Ligne en dessous",
      colLeft: "Colonne à gauche",
      colRight: "Colonne à droite",
      deleteRow: "Supprimer la ligne",
      deleteColumn: "Supprimer la colonne",
      headerRow: "Ligne d'en-tête",
      cellLabel: "Cellule {r}, {c}",
      shapeSection: "Forme",
      shapeRect: "Rectangle",
      shapeEllipse: "Ellipse",
      shapeLine: "Ligne",
      strokeColour: "Couleur du trait",
      fillColour: "Remplissage",
      noFill: "Aucun remplissage",
      strokeWidth: "Épaisseur du trait",
      flipLine: "Inverser le sens",
      deleteShape: "Supprimer la forme",
      tableNoAi: "Traduire et Réécrire ne fonctionnent pas encore sur les tableaux.",
      folderActions: "Actions du dossier",
      uncertainBanner: "{n} mots ont pu être mal lus et sont surlignés en jaune. Vérifiez-les par rapport à l'original.",
      uncertainNext: "Suivant",
      uncertainBlockDone: "Ce bloc est vérifié",
      uncertainAllDone: "Tout marquer comme vérifié",
    },
    message: {
      thinking: "Réflexion…",
      preparing: "Préparation de la réponse…",
      readingDocument: "Lecture du texte extrait…",
      searching: "Recherche d’informations…",
      analyzingDocument: "Analyse du document…",
      generating: "Génération de la réponse…",
      stopped: "Génération arrêtée",
      retry: "Réessayer",
      serviceNotice: "Un problème est survenu",
      regenerate: "Régénérer la réponse",
    },
    suggestions: {
      quickActionsTitle: "Continuer avec des actions rapides",
      followUpsTitle: "Questions de suivi suggérées",
      refresh: "Actualiser",
      refreshing: "Recherche de nouvelles questions…",
      loading: "Préparation des questions…",
      failed: "Impossible de suggérer des questions.",
      tryAgain: "Réessayer",
      limitReached: "Plus de nouvelles questions pour cette réponse.",
      translateTo: "Traduire en",
      askQuestion: "Demander : {question}",
      actions: {
        explain_more: "Expliquer davantage",
        summarize: "Résumer",
        create_table: "Créer un tableau",
        find_sources: "Trouver des sources",
        translate: "Traduire",
        get_examples: "Exemples",
        generate_code: "Générer du code",
        create_quiz: "Créer un quiz",
        compare: "Comparer",
        create_document: "Créer un document",
        extract_text: "Extraire le texte",
      },
      languageNames: { km: "Khmer", en: "Anglais", fr: "Français", zh: "Chinois" },
    },
    modes: {
      chat: {
        name: "Dialogue et documents",
        desc: "Posez des questions et analysez les documents joints",
      },
      translate: {
        name: "Khmer ↔ anglais",
        desc: "Traduisez des textes entre le khmer et l’anglais",
      },
      search: {
        name: "Recherche",
        desc: "Recherche factuelle sur le web et les données du Cambodge",
      },
      code: {
        name: "Code",
        desc: "Ingénierie logicielle, débogage et architectures",
      },
      image: {
        name: "Image & Art",
        desc: "Créer des illustrations culturelles ou retoucher des photos",
      },
    },
    modeMenu: { title: "Mode de conversation", hint: "Choisissez comment Sastra AI répond" },
    welcome: {
      greeting: "Bonjour",
      headlineStart: "Explorez le Savoir avec",
      headlineHighlight: "Sastra AI",
      subtitle: "Numérisez l'écriture khmère, discutez avec vos documents et suivez l'actualité en bref",
      quickPromptsLabel: "Requêtes populaires",
      cards: {
        angkor: {
          badge: "Discussion",
          title: "Discuter avec l'IA",
          subtitle: "Assistant IA",
          desc: "Posez des questions et échangez avec votre assistant IA khmer",
          prompt: "Bonjour ! Que pouvez-vous faire pour moi aujourd'hui ?",
        },
        language: {
          badge: "Traduction",
          title: "Traduction de langues",
          subtitle: "Khmer & Langues du monde",
          desc: "Traduisez et comprenez le khmer et les langues internationales",
          prompt: "Veuillez traduire le texte suivant en khmer et expliquer son sens.",
        },
        history: {
          badge: "Actualités",
          title: "Actualités en temps réel",
          subtitle: "Les titres du jour",
          desc: "Recevez les dernières nouvelles et annonces du jour",
          prompt: "Quelles sont les nouvelles et annonces les plus importantes aujourd'hui ?",
        },
        tech: {
          badge: "Documents",
          title: "Créer des documents",
          subtitle: "PDF & Word",
          desc: "Générez automatiquement des documents PDF et Word professionnels",
          prompt: "Aidez-moi à rédiger un document professionnel en khmer.",
        },
        economy: {
          badge: "Histoire",
          title: "Histoire khmère",
          subtitle: "Civilisation & Époques",
          desc: "Découvrez l'histoire et la civilisation du peuple khmer",
          prompt: "Décrivez l'histoire du Cambodge et de la civilisation khmère à travers les grandes époques.",
        },
      },
      pills: {
        popular: {
          label: "Fonctions populaires",
          prompt: "Recommandez les questions les plus fréquemment posées et les capacités clés de Sastra AI.",
        },
        angkor: {
          label: "Discuter avec l'IA",
          prompt: "Bonjour ! Que pouvez-vous faire pour moi aujourd'hui ?",
        },
        laws: {
          label: "Traduire un texte",
          prompt: "Veuillez traduire et expliquer un texte khmer en français.",
        },
        policies: {
          label: "Dernières actualités",
          prompt: "Quelles sont les nouvelles et annonces les plus importantes aujourd'hui ?",
        },
        startup: {
          label: "Créer un document",
          prompt: "Aidez-moi à créer un document PDF professionnel.",
        },
        python: {
          label: "Divertissement",
          prompt: "Racontez-moi une blague ou une courte histoire pour me divertir.",
        },
      },
    },
    settings: {
      title: "Paramètres",
      tabs: {
        profile: "Profil",
        appearance: "Apparence",
        models: "Modèles IA",
        shortcuts: "Raccourcis",
        logs: "Journaux",
      },
      languageLabel: "Langue de l'interface et des réponses",
      languageDesc: "Sélectionnez la langue de l'application et des réponses de l'IA",
      themeLabel: "Thème",
      fontLabel: "Typographie khmère",
      modelLabel: "Modèle d'Intelligence Artificielle",
      close: "Fermer",
      prefs: {
        tabGeneral: "Général",
        tabAccount: "Compte",
        tabPrivacy: "Confidentialité",
        descGeneral: "Langue et voix de lecture",
        descAppearance: "Fond d'écran, luminosité et polices",
        descModels: "Le modèle d'IA qui vous répond",
        descAccount: "Votre nom et votre photo",
        descPrivacy: "Ce qui est conservé et comment le supprimer",
        interfaceLanguage: "Langue de l'interface",
        interfaceLanguageDesc: "Menus, boutons et libellés.",
        replyLanguage: "Langue des réponses",
        replyLanguageDesc: "La langue dans laquelle Sastra AI répond.",
        replyAuto: "Auto",
        replyAutoDesc: "Comme votre message",
        intensity: "Luminosité du fond",
        intensityDesc: "Visibilité de l'image du temple derrière la conversation.",
        subtle: "Discret",
        balanced: "Équilibré",
        vivid: "Vif",
        wallpaper: "Fond d'écran",
        wallpaperDesc: "Image du temple derrière la conversation.",
        voice: "Voix de lecture",
        voiceDesc: "La voix utilisée quand vous faites lire une réponse.",
        guestTitle: "Vous utilisez une session invité",
        guestBody: "Créez un compte pour choisir votre nom et votre photo, et retrouver vos discussions à votre prochaine connexion.",
        localTitle: "Discussions dans ce navigateur",
        localBody: "Votre liste de discussions est enregistrée dans ce navigateur pour que vous puissiez y revenir.",
        clearAll: "Supprimer toutes les discussions",
        confirmClear: "Supprimer toutes les discussions de ce navigateur ? Cette action est irréversible.",
        confirmYes: "Tout supprimer",
        cancel: "Annuler",
        cleared: "Toutes les discussions ont été supprimées",
        serverTitle: "Sur le serveur Sastra AI",
        serverBody: "Les messages que vous envoyez sont aussi enregistrés sur le serveur, où les administrateurs de cette installation Sastra AI peuvent les consulter. Les documents que vous importez ne sont visibles que par vous et les administrateurs.",
        done: "Terminé",
        modelsCloud: "Google Gemini (cloud)",
        modelsLocal: "Sur cet ordinateur (Ollama)",
        modelsOtherCloud: "Autres modèles cloud",
      },
    },
    directory: {
      title: "Annuaire technologique et commercial du Cambodge",
      subtitle: "Explorez les entreprises, institutions bancaires et acteurs du numérique",
      searchPlaceholder: "Rechercher par nom d'entreprise, secteur ou mot-clé...",
      allSectors: "Tous les secteurs",
      noResults: "Aucun résultat trouvé",
      viewDetails: "Voir les détails",
      close: "Fermer",
      askAi: "Demander à l'IA",
      askAbout: "Demander à Sastra AI à propos de",
      visitWebsite: "Visiter le site",
    },
    documentsModal: {
      title: "Documents de référence RAG",
      subtitle: "Gérez vos documents importés pour enrichir les réponses de l'IA",
      noDocs: "Aucun document importé pour l'instant",
      upload: "Importer un document",
      selectForChat: "Sélectionner pour la discussion",
    },
    bookmarksModal: {
      title: "Messages épinglés",
      subtitle: "Questions et réponses épinglées dans le chat",
      noPins: "Aucun message épinglé pour le moment",
    },
    newsPanel: {
      title: "Actualités",
      subtitle: "Actualités du Cambodge et du monde, résumées par l'IA",
      searchPlaceholder: "Rechercher des actualités…",
      openSearch: "Rechercher des actualités",
      closeSearch: "Fermer la recherche",
      refresh: "Actualiser les actualités",
      categoriesLabel: "Catégories d'actualités",
      allNews: "Toutes les actualités",
      languageLabel: "Langue des titres",
      langAll: "Toutes les langues",
      langKhmer: "Khmer",
      langEnglish: "Anglais",
      clearDate: "Effacer le filtre de date",
      loading: "Chargement des actualités…",
      empty: "Aucun article ne correspond à vos filtres.",
      featured: "À la une",
      readDetails: "Lire les détails",
      askAI: "Demander à l'IA",
      bookmark: "Enregistrer l'article",
      removeBookmark: "Retirer des favoris",
      latest: "Dernières actualités",
      page: "Page {page}/{pages}",
      moreSoon: "D'autres actualités arrivent bientôt.",
      prevPage: "Page précédente",
      nextPage: "Page suivante",
      pageN: "Page {n}",
      filterByDate: "Filtrer par date",
      trending: "Tendances",
      updated: "Mis à jour {time} · Actualisé toutes les 15 minutes",
      prevMonth: "Mois précédent",
      nextMonth: "Mois suivant",
      clearFilter: "Effacer le filtre",
      today: "Aujourd'hui",
      back: "Retour aux actualités",
      aiSummary: "Résumé par l'IA",
      generating: "Lecture de l'article et rédaction du résumé…",
      summaryFailed: "Impossible de générer un résumé.",
      readOriginal: "Lire l'article original",
      readFull: "Lire l'article complet",
      basisExcerpt: "Résumé à partir de l'extrait de l'éditeur : l'article complet n'a pas pu être ouvert.",
      basisHeadline: "Cet article n'a pas pu être ouvert : il n'y a donc pas de résumé par l'IA.",
      loadFailed: "Impossible de charger les actualités.",
      justNow: "À l'instant",
      preparing: "Préparation de l'article pour le chat…",
      askPrompt: "Dites-m'en plus sur cette actualité et pourquoi elle est importante.\n\nTitre : {title}\nSource : {source} ({date})\nRésumé : {summary}\nLien : {url}",
      keyPoints: "Points clés",
      translation: "Traduction",
      basisArticle: "Résumé par l'IA à partir de l'article complet sur {site}.",
      translatedFrom: "Langue d'origine : {language}.",
      aiCaution: "L'IA peut se tromper. Vérifiez l'article original pour tout point important.",
      showSources: "Afficher la source de chaque point",
      hideSources: "Masquer les sources",
      fromArticle: "Extrait de l'article",
      unchecked: "Certains points n'ont pas pu être retrouvés dans l'article et ont été retirés. Lisez l'original avant de vous fier à ce résumé.",
      alsoReported: "Également rapporté par",
      askAboutNews: "Demander à l'IA à propos de cette actualité",
      readOriginalShort: "Lire l'original",
      share: "Partager",
      linkCopied: "Lien copié",
      shareFailed: "Impossible de partager cet article.",
      fullArticle: "Article complet",
      openingNote: "Voici le début de l'article. Le texte complet est sur {source}.",
      continueReading: "Continuer la lecture sur {source}",
      noOpening: "Le texte de l'article n'est pas disponible ici. Lisez-le sur {source}.",
      relatedNews: "Actualités liées",
      viewAll: "Tout voir",
      photoCredit: "Photo : {source}",
      video: "Vidéo",
      videoCredit: "Vidéo : {source}",
      moreVideos: "Autres vidéos de l'article",
      categories: {
        general: "Général",
        politics: "Politique",
        business: "Économie",
        startups: "Startups",
        technology: "Technologie",
        agriculture: "Agriculture",
        sports: "Sports",
        health: "Santé",
        education: "Éducation",
        environment: "Environnement",
        culture: "Culture",
        world: "Monde",
        region: "Région",
        government: "Gouvernement",
      },
      regions: { Cambodia: "Cambodge", World: "Monde" },
    },
  },

  // ─────────────────────────────────────────────────────────────
  // 🇨🇳 中文 (SIMPLIFIED CHINESE)
  // ─────────────────────────────────────────────────────────────
  zh: {
    common: {
      appName: "Sastra AI",
      tagline: "高棉文数字化助手",
      wisdomQuote: "“知识就是力量”",
      wisdomSub: "融合千年古老智慧与现代前沿智能",
      loading: "正在处理中...",
      save: "保存",
      cancel: "取消",
      close: "关闭",
      delete: "删除",
      clear: "清空",
      send: "发送消息",
      search: "搜索",
      copy: "复制",
      copied: "已复制！",
      share: "分享",
      download: "下载",
      guest: "访客",
      admin: "皇家管理员",
      member: "认证用户",
    },
    nav: {
      home: "首页",
      history: "历史记录",
      documents: "知识库文档",
      news: "新闻",
      settings: "系统设置",
      newChat: "聊天",
      startNewChat: "新建对话",
      collapseSidebar: "收起侧边栏 (Ctrl+B)",
      expandSidebar: "展开侧边栏",
      suggestedTopics: "推荐探索主题",
      noPastConversations: "暂无历史对话记录",
      recent: "最近对话",
      conversationsHint: "你的对话会显示在这里。",
      deleteConversation: "删除对话",
      today: "今天",
      yesterday: "昨天",
      previous7Days: "过去 7 天",
      previous30Days: "过去 30 天",
      noConversationsMatch: "没有匹配的对话。",
      learning: "学习",
      clearAll: "清空所有记录",
    },
    learning: {
      title: "学习",
      subtitle: "Sastra AI 提供的系统化课程、课节与知识。",
      start: "开始学习",
      comingSoon: "即将推出",
      lessonsCount: "{n} 节课",
      progress: "已完成 {done}/{total}",
      allMajors: "全部专业",
      mapHint: "点击主题开始学习。使用箭头展开或收起分支。拖动可移动，滚动可缩放。",
      expandAll: "全部展开",
      collapseAll: "全部收起",
      fit: "适应屏幕",
      zoomIn: "放大",
      zoomOut: "缩小",
      openBranch: "展开分支：{name}",
      closeBranch: "收起分支：{name}",
      overview: "概览",
      lessonLoading: "正在编写课程…",
      lessonSlow: "新课程第一次编写可能需要一到两分钟，之后即可立即打开。",
      resizePanel: "调整课程面板宽度（拖动或使用方向键 · 双击还原）",
      lessonFailed: "暂时无法编写这节课。",
      retry: "重试",
      markDone: "标记为已完成",
      doneLabel: "已完成",
      nextTopic: "下一个主题",
      askPlaceholder: "就这节课提问…",
      send: "发送",
      you: "你",
      tutor: "Sastra AI",
      closeLesson: "关闭课程",
      loadFailed: "无法加载路线图。",
      lessonFrom: "已保存的课程",
      askSimpler: "讲得更简单些",
      askExample: "再举一个例子",
      askQuiz: "考考我",
      askRealWorld: "现实生活中哪里会用到？",
      thinking: "思考中…",
      stop: "停止",
      searchPlaceholder: "搜索课节、课程、主题…",
      clearSearch: "清除搜索",
      continueBadge: "继续学习",
      startBadge: "从这里开始",
      continueCta: "继续学习",
      reviewCta: "复习课节",
      upNext: "下一节：{name}",
      courseDone: "你已学完所有课节，可随时复习。",
      progressPct: "已完成 {done}/{total} 节课（{pct}%）",
      allCourses: "全部课程",
      allPaths: "全部学习路线",
      searchResults: "课程",
      topicResults: "课节与主题",
      searching: "搜索中…",
      noResults: "没有与“{q}”匹配的内容。",
      noCourses: "这里暂时还没有课程。",
      sortLabel: "排序",
      sortRecommended: "推荐",
      sortName: "按名称",
      sortProgress: "按进度",
      gridView: "网格视图",
      listView: "列表视图",
      myLearning: "我的学习",
      coursesStarted: "进行中的课程",
      lessonsDone: "已完成课节",
      lessonsLeft: "剩余课节",
      overallProgress: "进度",
      myLearningEmpty: "开始一门课程后，你的进度会显示在这里。",
      recommended: "为你推荐",
      readyNow: "已就绪",
      readyHint: "已写好：可立即打开",
      goalTitle: "学习目标",
      goalText: "本周学习 {n} 节课",
      goalEmpty: "设定每周目标，保持稳定的学习节奏。",
      goalReached: "本周目标已达成，太棒了！",
      setGoal: "设定目标",
      changeGoal: "修改目标",
      goalPick: "每周课节数",
      removeGoal: "移除目标",
      cancel: "取消",
      categories: {technology: "科技与人工智能", business: "商业", languages: "语言", science: "科学与数学", engineering: "工程", social: "社会科学", health: "健康", arts: "艺术与设计", agriculture: "农业"},
    },
    codeLab: {
      title: "Code Lab",
      backToLesson: "返回课节",
      backToLearning: "返回学习",
      opening: "正在打开 Code Lab…",
      notFound: "无法打开此项目。",
      projectTitle: "项目名称",
      saved: "已保存",
      saving: "正在保存…",
      unsaved: "尚未保存",
      saveFailed: "保存失败",
      run: "运行",
      runShortcut: "运行 (Ctrl+Enter)",
      stop: "停止",
      loadingPython: "正在加载 Python…（首次运行需要一点时间）",
      running: "正在运行…",
      finished: "用时 {s} 秒完成",
      failed: "因错误而停止",
      stopped: "已停止。",
      timedOut: "{s} 秒后已停止。是否有永不结束的循环？",
      cantRun: "无法运行 {name}。请打开 .py、.js 或 .html 文件。",
      needsInput: "你的程序需要输入。请在“输入”标签中填写，每个 input() 一行，然后再次运行。",
      explorer: "资源管理器",
      newFile: "新建文件",
      newFilePlaceholder: "name.py",
      rename: "重命名",
      deleteFile: "删除 {name}",
      confirmDelete: "再次点击以删除",
      badName: "请使用字母、数字、- 和 _，并以 .py .js .html .css .json .txt .md 或 .csv 结尾",
      nameTaken: "已有名为 {name} 的文件。",
      closeTab: "关闭 {name}",
      noFileOpen: "请从资源管理器中打开一个文件。",
      output: "输出",
      input: "输入",
      preview: "预览",
      clearOutput: "清除输出",
      expandPanel: "放大面板",
      shrinkPanel: "缩小面板",
      inputHelp: "程序通过 input() 读取的内容，每行一条。",
      noOutput: "运行代码（Ctrl+Enter）即可查看输出。",
      askAboutError: "向 Sastra AI 询问这个错误",
      exercise: "练习",
      checkAnswer: "检查我的答案",
      checking: "正在检查…",
      allPassed: "全部 {n} 项检查通过，做得好！",
      somePassed: "{total} 项检查中通过 {passed} 项",
      showHint: "显示提示",
      showSolution: "显示答案",
      hideSolution: "隐藏答案",
      ai: "Sastra AI",
      aiIntro: "就你的代码提问：错误是什么意思、为什么不起作用，或者如何实现某个功能。",
      aiPlaceholder: "就你的代码提问…",
      explainError: "解释最近的错误",
      send: "发送",
      thinking: "思考中…",
      aiFailed: "暂时无法生成回答。",
      projects: "我的项目",
      noProjects: "还没有其他项目。",
      deleteProject: "删除 {name}",
      lnCol: "行 {line}，列 {col}",
      inBrowser: "在你的浏览器中运行",
      closePanel: "关闭面板",
      openInLab: "在 Code Lab 中打开",
      practice: "在 Code Lab 中练习",
      practiceLoading: "正在编写练习…",
      practiceNone: "本课节没有编程练习",
      practiceFailed: "无法生成练习，请重试。",
      openFailed: "Code Lab 无法打开，请重试。",
    },
    topics: {
      angkor: {
        title: "关于吴哥窟",
        sub: "古代高棉帝国与建筑艺术",
        prompt: "请详细介绍吴哥窟的建造历史、宏伟的建筑工艺以及古代高棉帝国的灿烂文明。",
      },
      language: {
        title: "高棉语学习",
        sub: "日常会话、发音与语法",
        prompt: "请系统讲解柬埔寨高棉语的基础语法、日常礼貌用语及实用对话句型。",
      },
      history: {
        title: "高棉历史长河",
        sub: "柬埔寨各大历史演变时期",
        prompt: "请梳理柬埔寨从扶南、真腊、吴哥帝国直至现代各时期的重要历史进程与文明发展。",
      },
      tech: {
        title: "柬埔寨科技生态",
        sub: "科技创投与人工智能创新",
        prompt: "请介绍柬埔寨当前的科技创业生态圈、数字经济政策以及人工智能技术的发展现状。",
      },
      economy: {
        title: "柬埔寨经济与金融",
        sub: "Bakong 央行数字系统与投资",
        prompt: "请分析柬埔寨当前的宏观经济形势、主要增长支柱产业以及国家银行 Bakong 数字支付系统的应用前景。",
      },
    },
    topbar: {
      directory: "机构名录",
      docs: "参考文档",
      notifications: "系统通知",
      account: "用户账户",
      profile: "个人资料",
      settingsAndModels: "系统设置与 AI 模型",
      adminConsole: "管理后台",
      signOut: "退出登录",
      signIn: "登录系统",
      createAccount: "创建账户",
      allSystemsNormal: "系统所有服务均运行平稳，健康度 100%。",
      docsReferenced: "篇参考文档已选用",
    },
    docGen: {
      button: "生成文档",
      title: "创建新文档",
      subtitle: "描述您想要的内容，Sastra AI 将为您撰写完整的文档。",
      prompt: "说明",
      promptPlaceholder: "例如：撰写一份关于柬埔寨 AI 市场的分析报告...",
      format: "格式",
      generate: "生成文档",
      generating: "生成中...",
      drafting: "正在为您撰写文档，请稍候...",
      download: "下载",
      again: "再创建一个",
      close: "关闭",
      error: "出现错误，请重试。",
      examples: "试试示例：",
      example1: "撰写一份关于柬埔寨 AI 市场的分析报告",
      example2: "创建一份包含预算和时间表的专业项目提案",
      viewInFiles: "在“我的文件”中查看",
    },
    input: {
      placeholder: "向 Sastra AI 提问…",
      shortcuts: "按 Enter 发送 · Shift + Enter 换行 · 输入 / 触发快捷菜单 · 输入 @ 添加文档、新闻或课程",
      shortcutsHelp: "↑ ↓ 导航 · Enter 选择 · Esc 关闭",
      attachImages: "上传图片",
      voiceInput: "语音输入",
      stopListening: "停止录音",
      sendMessage: "发送消息 (Enter)",
      stopGenerating: "停止生成",
      clearInput: "清空输入框",
      slashTitle: "我的文件",
      docsFolders: "您的文件夹：选择要总结的文档",
      docsBack: "返回文件夹",
      docsNoFolders: "还没有文件夹。请先在“我的文件”中上传文档。",
      docsOpenFiles: "打开我的文件",
      docsEmptyFolder: "此文件夹中还没有文档。",
      docsNotReady: "正在转录…",
      docsFailed: "转录失败",
      docsNoMatch: "没有与“{q}”匹配的内容。",
      summarizeDoc: "请总结文档“{name}”：主要内容、关键信息（姓名、日期、数字）以及文档用途。",
      askingAbout: "正在询问",
      removeDoc: "移除",
      docsHint: "输入 / 从文件夹中选择文档",
      mentionTitle: "添加到消息",
      mentionDocuments: "文档",
      mentionDocumentsHint: "文件夹中的文件",
      mentionNews: "新闻",
      mentionNewsHint: "最新报道",
      mentionLearning: "学习",
      mentionLearningHint: "各专业的课程",
      mentionLessonReady: "课程已编写",
      mentionNoDocs: "还没有文档。",
      mentionNoNews: "还没有新闻。",
      mentionLimit: "一条消息最多可附加 {n} 项。",
      mentionLoadFailed: "无法加载此列表。",
      mentionKindDoc: "文档",
      mentionKindNews: "新闻",
      mentionKindLesson: "课程",
    },
    files: {
      navMyFiles: "文档",
      title: "我的文件夹",
      subtitle: "上传 PDF 和图片 —— Sastra AI 会将其转写为可编辑的文本。",
      newFolder: "新建文件夹",
      folderNamePlaceholder: "文件夹名称",
      create: "创建",
      rename: "重命名",
      delete: "删除",
      deleteFolderConfirm: "删除此文件夹及其中所有文件？此操作无法撤销。",
      deleteFileConfirm: "删除此文件？此操作无法撤销。",
      cancel: "取消",
      noFolders: "创建一个文件夹即可开始上传文件。",
      emptyFolder: "将 PDF 或图片拖放到这里，或选择要上传的文件。",
      upload: "上传文件",
      dropHere: "松开以上传文件",
      acceptedTypes: "PDF、PNG、JPEG 或 WebP · 最大 25 MB · 最多 30 页",
      uploading: "正在上传…",
      uploaded: "已上传 {n} 个文件",
      processing: "正在转写…",
      processingPages: "正在转写第 {done} 页，共 {total} 页…",
      ready: "就绪",
      failed: "失败",
      retry: "重试",
      open: "打开",
      pagesCount: "{n} 页",
      wordsCount: "{n} 个词",
      trainingConsent: "帮助改进高棉文识别",
      trainingConsentHelp: "允许 Sastra AI 使用此文档和您的修改来测试和训练其高棉文识别。默认关闭，您可以随时关闭，但已用于训练模型的文档无法从模型中移除。",
      trainingConsentFailed: "无法保存此选择。",
      filesCount: "{n} 个文件",
      uploadFailed: "无法上传 {name}：{reason}",
      unsupported: "{name} 不是 PDF 或图片。",
      tooBig: "{name} 超过 25 MB。",
      back: "返回文件夹",
      saved: "已保存",
      saving: "正在保存…",
      unsaved: "有未保存的更改",
      saveFailed: "保存失败 —— 正在重试",
      conflict: "此文件已在其他地方被修改。请重新加载以查看最新版本。",
      reload: "重新加载",
      viewOriginal: "原件",
      viewEdited: "编辑稿",
      viewSide: "并排",
      showBoxes: "显示框",
      hideBoxes: "隐藏框",
      export: "导出",
      exportDocx: "Word (.docx)",
      exportPdf: "PDF",
      exportMd: "Markdown",
      exporting: "正在准备下载…",
      undo: "撤销",
      redo: "重做",
      typeTitle: "标题",
      typeHeading: "小标题",
      typeBody: "正文",
      typeCaption: "说明文字",
      typeList: "列表项",
      bold: "粗体",
      italic: "斜体",
      underline: "下划线",
      textColor: "文字颜色",
      highlight: "高亮",
      textSection: "文字",
      paragraphSection: "段落",
      customColour: "其他颜色",
      colourNames: { ink: "墨色", grey: "灰色", gold: "金色", red: "红色", blue: "蓝色", green: "绿色", yellow: "黄色", mint: "薄荷绿", pink: "粉色", sky: "天蓝色" },
      freeLayout: "自由布局",
      freeLayoutOn: "自由布局：像幻灯片一样随意移动内容块",
      freeLayoutOff: "返回文档布局",
      freeHint: "拖动以移动 · 双击编辑文字 · 方向键微调",
      arrange: "位置和大小",
      posX: "X 位置",
      posY: "Y 位置",
      boxWidth: "宽度",
      boxHeight: "高度",
      alignToPage: "与页面对齐",
      bringForward: "上移一层",
      sendBackward: "下移一层",
      duplicate: "复制",
      freeLayoutTip: "想像在 Canva 或 PowerPoint 中编辑幻灯片一样，把标题、表格和文字放到页面任意位置？请开启自由布局。",
      freeLayoutWordNote: "PDF 会保留此确切位置。Word 和 Markdown 按从上到下的顺序排列内容块。",
      alignPage: { left: "左对齐", center: "水平居中", right: "右对齐", top: "顶端对齐", middle: "垂直居中", bottom: "底端对齐" },
      templates: "模板",
      templatesIntro: "从现成的高棉语文档开始，然后填写虚线处。",
      newDocument: "新建文档",
      templateSearch: "搜索模板",
      templateAll: "全部",
      useTemplate: "使用此模板",
      addTemplatePages: "添加为新页面",
      replaceWithTemplate: "替换此文档",
      templateUndoNote: "替换后可按 Ctrl+Z 撤销。",
      templateNone: "没有匹配的模板。",
      templatePick: "请选择一个模板",
      templateCreating: "正在创建…",
      shapeImage: "图片",
      elements: "元素",
      elementsSearch: "搜索元素",
      elementsAll: "全部",
      elementsTab: "元素",
      uploadsTab: "我的图片",
      uploadPicture: "上传图片",
      uploadHint: "PNG、JPEG 或 WebP，最大 8 MB：您的标志、签名或照片。只有您能看到您的图片。",
      pictureUploading: "正在上传…",
      uploadsEmpty: "还没有图片。上传一次您机构的标志，即可在所有文档中使用。",
      pictureUploadFailed: "无法上传图片。",
      deletePicture: "删除图片",
      deletePictureConfirm: "要从您的图片中删除“{name}”吗？使用它的文档将显示空白图片。",
      noElements: "没有与“{q}”匹配的内容。",
      pictureSection: "图片",
      pictureColour: "颜色",
      originalColours: "原始颜色",
      opacity: "不透明度",
      behindText: "置于文字下方",
      border: "边框",
      borderColour: "边框颜色",
      replacePicture: "替换图片",
      replacingHint: "选择一张图片以替换所选图片。",
      cancelReplace: "取消",
      insertPicture: "图片或标志",
      dragHint: "点击添加，或拖到页面上。",
      closeElements: "关闭",
      tour: {
        start: "功能导览",
        next: "下一步",
        back: "上一步",
        skip: "跳过导览",
        done: "完成",
        stepOf: "{n} / {total}",
        steps: {
          welcome: { title: "欢迎使用文档编辑器", body: "快速了解编辑器的重要位置，大约需要一分钟。您可以随时跳过，或使用键盘上的 ← → 键。" },
          document: { title: "您的文档", body: "文档名称、版本号和保存状态。更改会自动保存，也可以按 Ctrl+S 立即保存。" },
          view: { title: "原件与文本", body: "显示原始扫描件、编辑后的文本，或两者并排显示。打开“显示框”可查看每行文字的识别位置。" },
          original: { title: "原始扫描件", body: "点击一个框即可跳到对应的文本。使用“区域”工具可以绘制、移动或调整框的大小。" },
          tools: { title: "扫描件工具", body: "“选择”(V) 选中框或文本块，“区域”(R) 在扫描件上绘制新框，“文本”(T) 在您点击的位置添加文字。" },
          insert: { title: "插入", body: "添加文本框、表格或形状：矩形、椭圆或直线。" },
          templates: { title: "模板", body: "从现成的高棉语文档开始：信函、合同、证书、报告等。" },
          elements: { title: "元素与标志", body: "添加高棉纹饰、边框、分隔线、图标和占位图，或上传一次您机构的标志，即可在所有文档中使用。" },
          freeLayout: { title: "自由布局", body: "像幻灯片一样把文本块放在页面任意位置。拖动可移动，拉动角可调整大小，双击可编辑文字。" },
          undo: { title: "撤销与重做", body: "出错了？按 Ctrl+Z 撤销，按 Ctrl+Y 重做。" },
          format: { title: "文本格式", body: "选中一个文本块，然后更改其类型、字体、字号、粗体、颜色、高亮、对齐方式或项目符号。" },
          ai: { title: "AI 写作助手", body: "将选中的文本翻译成高棉语、英语、法语或中文，或让 AI 改写。由您决定接受还是拒绝结果。" },
          askAi: { title: "就此文档询问 AI", body: "把这份文档发送到聊天中，并就其内容提问。" },
          page: { title: "您的页面", body: "点击任意文字即可开始输入。选中的文本块会显示边框，工具栏和设计面板会作用于它。" },
          panel: { title: "设计面板", body: "微调选中的文本块：间距、缩进和颜色。您还可以在这里更改文档样式、编辑表格和排列文本块。" },
          paper: { title: "纸张", body: "选择纸张大小（A4、Letter…），并将页面设为纵向或横向。" },
          export: { title: "导出", body: "将文档下载为 Word (.docx)、PDF、Markdown 或纯文本。" },
          more: { title: "更多", body: "重命名、查找和替换、专注模式、复制全部文本以及界面语言。" },
          pages: { title: "页面", body: "在页面之间切换、添加新页面并显示页面缩略图。" },
          zoom: { title: "缩放", body: "放大或缩小、让页面适合屏幕，或进入全屏。" },
          help: { title: "随时再次查看导览", body: "就这些！按此按钮即可再次查看本导览。" },
        },
      },
      templateCreateFailed: "无法创建文档。",
      templateApplied: "已添加模板。",
      templateTooManyPages: "这将超过页数上限。",
      templateNotIncluded: "身份证、出生证明、护照、地契、文凭等只能由政府机关签发的证件不提供模板。如需数字化，请上传扫描件。",
      templatePreviewHint: "选择任意模板即可放大查看高棉语排版、版式结构和可填写空白处。",
      templateExpandPreview: "放大预览区",
      templateCollapsePreview: "收起预览区",
      templateClearSearch: "清除搜索",
      writtenDocument: "文档",
      tableBorders: "边框",
      templateCategories: { blank: "空白", legal: "法律文书", office: "公文信函", ceremony: "仪式与社区", career: "工作与证书", business: "商务", agreement: "合同", heritage: "古籍文献", publishing: "出版" },
      align: "对齐",
      alignLeft: "左对齐",
      alignCenter: "居中",
      alignRight: "右对齐",
      alignJustify: "两端对齐",
      rewrite: "改写",
      translate: "翻译",
      rewriting: "正在改写…",
      translating: "正在翻译…",
      translateTo: "翻译为",
      design: "设计",
      info: "信息",
      type: "类型",
      script: "文字",
      scriptKhmer: "高棉文",
      scriptLatin: "拉丁文",
      scriptMixed: "混合",
      font: "字体",
      weight: "字重",
      size: "字号",
      lineHeight: "行高",
      letterSpacing: "字间距",
      spacingAfter: "段后间距",
      alignment: "对齐",
      colour: "颜色",
      none: "无",
      selectBlock: "在页面上选择一个文本块以设置样式。",
      addBlock: "添加文本块",
      deleteBlock: "删除文本块",
      pageOf: "第 {n} 页，共 {total} 页",
      page: "第 {n} 页",
      zoomIn: "放大",
      zoomOut: "缩小",
      zoomFitWidth: "适合宽度",
      zoomFitPage: "适合整页",
      zoomActualSize: "实际大小 (100%)",
      zoomLevel: "缩放",
      stillProcessing: "Sastra AI 正在转写此文件…",
      failedHere: "转写失败：{error}",
      infoName: "名称",
      infoType: "类型",
      infoSize: "大小",
      infoPages: "页数",
      infoWords: "词数",
      infoVersion: "版本",
      infoCreated: "上传时间",
      infoUpdated: "最后保存",
      emptyPage: "此页未找到文字。",
      loading: "正在加载…",
      notFound: "找不到此文件。",
      regular: "常规",
      semibold: "半粗",
      boldWeight: "粗体",
      original: "原件",
      edited: "编辑稿",
      folders: "文件夹",
      moveTo: "移动到",
      movedToFolder: "已移动到文件夹",
      genDocs: {
        title: "已生成的文档",
        subtitle: "创建新文档，并找到从聊天中保存的文档。",
        saved: "已保存",
        generate: "生成文档",
        sectionTitle: "已保存的文档",
        showing: "显示",
        noneShown: "显示 0 个",
        searchPlaceholder: "搜索文档",
        allFormats: "所有格式",
        newest: "最新优先",
        oldest: "最早优先",
        empty: "还没有生成的文档。",
        noMatches: "没有符合您搜索的文档。",
        clearFilters: "清除筛选",
        edit: "编辑",
        download: "下载",
        rename: "重命名",
        delete: "删除",
        deleteConfirm: "删除此生成的文件？",
        cancel: "取消",
        loading: "加载中…",
      },
      originalUnavailable: "无法显示原始文件。",
      onePage: "1 页",
      oneFile: "1 个文件",
      searchPlaceholder: "搜索文件…（例如 1.jpg）",
      statFiles: "文件",
      statSize: "总大小",
      statUpdated: "最近更新",
      selectAll: "全选",
      selected: "已选择 {n} 个",
      deleteSelected: "删除所选",
      deleteSelectedConfirm: "删除 {n} 个文件？此操作无法撤销。",
      viewGrid: "网格",
      viewList: "列表",
      sortBy: "排序",
      sortNameAsc: "名称 (A–Z)",
      sortNameDesc: "名称 (Z–A)",
      sortNewest: "最新优先",
      sortOldest: "最早优先",
      sortSize: "最大优先",
      filter: "筛选",
      filterAll: "全部文件",
      filterReady: "就绪",
      filterProcessing: "转写中",
      filterFailed: "失败",
      filterImages: "图片",
      filterPdfs: "PDF",
      showingRange: "显示 {from}–{to}，共 {total} 个",
      perPage: "每页 {n} 个",
      prevPage: "上一页",
      nextPage: "下一页",
      uploadFolder: "上传文件夹",
      skippedFiles: "已跳过 {n} 个非 PDF 或图片的文件。",
      moreActions: "更多操作",
      downloadOriginal: "下载原件",
      retranscribe: "重新转写",
      retranscribeConfirm: "重新转写此文件？你的编辑将被替换。",
      noMatches: "没有符合搜索或筛选条件的文件。",
      toolSelect: "选择",
      toolRegion: "区域",
      toolText: "文本",
      toolSelectHint: "点击方框或文本块即可选中并编辑文字。",
      toolRegionHint: "在原件上拖动以绘制区域 · 拖动框以移动 · 拖动角以调整大小",
      toolTextHint: "点击方框可编辑其文字；点击原件上的空白处可在该位置添加文字。",
      pagesPanel: "页面",
      addPage: "添加页面",
      hidePages: "隐藏页面",
      showPages: "显示页面",
      fullscreen: "全屏",
      exitFullscreen: "退出全屏",
      bulletList: "项目符号列表",
      typeTable: "表格",
      insert: "插入",
      insertText: "文本块",
      insertTable: "表格",
      insertRect: "矩形",
      insertEllipse: "椭圆",
      insertLine: "线条",
      paper: "纸张",
      portrait: "纵向",
      landscape: "横向",
      marginMm: "页边距（毫米）",
      pageSettings: "页面",
      documentStyle: "文档样式",
      pageOverflow: "文字超出了 {size} 页面的末尾。请缩小文字或选择更大的纸张。",
      tableSection: "表格",
      rowAbove: "在上方插入行",
      rowBelow: "在下方插入行",
      colLeft: "在左侧插入列",
      colRight: "在右侧插入列",
      deleteRow: "删除行",
      deleteColumn: "删除列",
      headerRow: "标题行",
      cellLabel: "单元格 {r}, {c}",
      shapeSection: "形状",
      shapeRect: "矩形",
      shapeEllipse: "椭圆",
      shapeLine: "线条",
      strokeColour: "线条颜色",
      fillColour: "填充",
      noFill: "无填充",
      strokeWidth: "线条粗细",
      flipLine: "翻转方向",
      deleteShape: "删除形状",
      tableNoAi: "翻译和改写暂不支持表格。",
      folderActions: "文件夹操作",
      uncertainBanner: "有 {n} 个词可能识别有误，已用黄色标出。请对照原件核对。",
      uncertainNext: "下一个",
      uncertainBlockDone: "此段已核对",
      uncertainAllDone: "全部标记为已核对",
    },
    message: {
      thinking: "正在思考…",
      preparing: "正在准备回复…",
      readingDocument: "正在读取提取的文本…",
      searching: "正在搜索信息…",
      analyzingDocument: "正在分析您的文档…",
      generating: "正在生成回复…",
      stopped: "已停止生成",
      retry: "重试",
      serviceNotice: "出现问题",
      regenerate: "重新生成回答",
    },
    suggestions: {
      quickActionsTitle: "快捷操作",
      followUpsTitle: "推荐的后续问题",
      refresh: "换一批",
      refreshing: "正在生成新问题…",
      loading: "正在准备问题…",
      failed: "无法生成推荐问题。",
      tryAgain: "重试",
      limitReached: "这个回答的新问题已全部显示。",
      translateTo: "翻译成",
      askQuestion: "提问：{question}",
      actions: {
        explain_more: "详细解释",
        summarize: "总结",
        create_table: "生成表格",
        find_sources: "查找来源",
        translate: "翻译",
        get_examples: "举例说明",
        generate_code: "生成代码",
        create_quiz: "生成测验",
        compare: "比较",
        create_document: "生成文档",
        extract_text: "提取文字",
      },
      languageNames: { km: "高棉语", en: "英语", fr: "法语", zh: "中文" },
    },
    modes: {
      chat: {
        name: "高棉语对话与文档",
        desc: "用高棉语或英语提问并分析所附文档",
      },
      translate: {
        name: "高棉语 ↔ 英语",
        desc: "在高棉语和英语之间翻译文本",
      },
      search: {
        name: "深度检索",
        desc: "联网搜索真实世界资讯与柬埔寨本土数据库",
      },
      code: {
        name: "代码编写",
        desc: "专业软件工程开发、Debug 与架构设计",
      },
      image: {
        name: "图像与艺术",
        desc: "生成具有高棉文化底蕴的艺术图像或编辑照片",
      },
    },
    modeMenu: { title: "对话模式", hint: "选择 Sastra AI 的回答方式" },
    welcome: {
      greeting: "您好",
      headlineStart: "与 Sastra AI 一起探索",
      headlineHighlight: "Sastra AI",
      subtitle: "识别高棉文手写、与文档对话、速览新闻摘要",
      quickPromptsLabel: "热门快捷提问",
      cards: {
        angkor: {
          badge: "智能对话",
          title: "与 AI 对话",
          subtitle: "AI 助手",
          desc: "向高棉语 AI 助手提问并交流",
          prompt: "您好！今天我能为您做些什么？",
        },
        language: {
          badge: "语言翻译",
          title: "多语言翻译",
          subtitle: "高棉语与世界语言",
          desc: "翻译并理解高棉语及国际语言",
          prompt: "请将以下文本翻译成高棉语并解释其含义。",
        },
        history: {
          badge: "实时新闻",
          title: "今日新闻",
          subtitle: "今日头条",
          desc: "获取今天的最新新闻与公告",
          prompt: "今天有哪些重要的新闻和公告？",
        },
        tech: {
          badge: "文档创作",
          title: "创建文档",
          subtitle: "PDF 与 Word",
          desc: "自动生成专业的 PDF 和 Word 文档",
          prompt: "请帮我用高棉语起草一份专业文档。",
        },
        economy: {
          badge: "高棉历史",
          title: "柬埔寨历史",
          subtitle: "文明与时代",
          desc: "了解高棉民族的历史与文明",
          prompt: "请按主要历史时期介绍柬埔寨与高棉文明的历史。",
        },
      },
      pills: {
        popular: {
          label: "热门功能",
          prompt: "请推荐 Sastra AI 用户最常使用的核心功能与热门提问方向。",
        },
        angkor: {
          label: "与 AI 对话",
          prompt: "您好！今天我能为您做些什么？",
        },
        laws: {
          label: "翻译文本",
          prompt: "请将一段高棉语文本翻译成中文并解释。",
        },
        policies: {
          label: "最新新闻",
          prompt: "今天有哪些重要的新闻和公告？",
        },
        startup: {
          label: "创建文档",
          prompt: "请帮我创建一份专业的 PDF 文档。",
        },
        python: {
          label: "休闲娱乐",
          prompt: "给我讲个笑话或短故事娱乐一下。",
        },
      },
    },
    settings: {
      title: "系统设置",
      tabs: {
        profile: "个人信息",
        appearance: "界面外观",
        models: "AI 模型",
        shortcuts: "快捷键",
        logs: "系统日志",
      },
      languageLabel: "系统语言与 AI 回复语言",
      languageDesc: "选择整个应用界面的展示语言及 AI 的主要回复语言",
      themeLabel: "主题模式",
      fontLabel: "高棉字体样式",
      modelLabel: "人工智能大语言模型 (AI Model)",
      close: "关闭",
      prefs: {
        tabGeneral: "通用",
        tabAccount: "账户",
        tabPrivacy: "隐私",
        descGeneral: "语言和朗读语音",
        descAppearance: "壁纸、亮度和字体",
        descModels: "为你回答的 AI 模型",
        descAccount: "你的名字和头像",
        descPrivacy: "保存了哪些数据以及如何删除",
        interfaceLanguage: "界面语言",
        interfaceLanguageDesc: "菜单、按钮和标签。",
        replyLanguage: "回复语言",
        replyLanguageDesc: "Sastra AI 回答时使用的语言。",
        replyAuto: "自动",
        replyAutoDesc: "与你的消息相同",
        intensity: "壁纸亮度",
        intensityDesc: "对话背后寺庙图片的显示强度。",
        subtle: "柔和",
        balanced: "均衡",
        vivid: "鲜明",
        wallpaper: "壁纸",
        wallpaperDesc: "对话背后的寺庙图片。",
        voice: "朗读语音",
        voiceDesc: "朗读回复时使用的声音。",
        guestTitle: "你正在使用访客会话",
        guestBody: "创建账户即可设置自己的名字和头像，并在下次登录时找回你的对话。",
        localTitle: "此浏览器中的对话",
        localBody: "你的对话列表保存在此浏览器中，方便你随时回来查看。",
        clearAll: "删除所有对话",
        confirmClear: "删除此浏览器中的所有对话？此操作无法撤销。",
        confirmYes: "全部删除",
        cancel: "取消",
        cleared: "已删除所有对话",
        serverTitle: "在 Sastra AI 服务器上",
        serverBody: "你发送的消息也会保存在服务器上，此 Sastra AI 实例的管理员可以查看。你上传的文档只有你和管理员可以看到。",
        done: "完成",
        modelsCloud: "Google Gemini（云端）",
        modelsLocal: "本机运行（Ollama）",
        modelsOtherCloud: "其他云端模型",
      },
    },
    directory: {
      title: "柬埔寨科技与商业生态名录",
      subtitle: "检索经官方认证的柬埔寨企业、银行机构与科技创新组织",
      searchPlaceholder: "输入公司名称、行业板块或关键词搜索...",
      allSectors: "所有行业板块",
      noResults: "未找到符合条件的机构或企业",
      viewDetails: "查看机构详情",
      close: "关闭",
      askAi: "问 AI",
      askAbout: "向 Sastra AI 询问",
      visitWebsite: "访问网站",
    },
    documentsModal: {
      title: "RAG 知识库文档",
      subtitle: "管理供 AI 检索与阅读的背景知识文档",
      noDocs: "知识库中暂无文档",
      upload: "上传新文档",
      selectForChat: "勾选参与对话问答",
    },
    bookmarksModal: {
      title: "已收藏的消息",
      subtitle: "您在对话中标记保存的重要见解与回复",
      noPins: "暂无收藏的消息",
    },
    newsPanel: {
      title: "新闻",
      subtitle: "柬埔寨与全球新闻，AI 智能摘要",
      searchPlaceholder: "搜索新闻…",
      openSearch: "搜索新闻",
      closeSearch: "关闭搜索",
      refresh: "刷新新闻",
      categoriesLabel: "新闻分类",
      allNews: "全部新闻",
      languageLabel: "标题语言",
      langAll: "所有语言",
      langKhmer: "高棉语",
      langEnglish: "英语",
      clearDate: "清除日期筛选",
      loading: "正在加载新闻…",
      empty: "没有符合筛选条件的新闻。",
      featured: "精选",
      readDetails: "阅读详情",
      askAI: "询问 AI",
      bookmark: "收藏新闻",
      removeBookmark: "取消收藏",
      latest: "最新新闻",
      page: "第 {page}/{pages} 页",
      moreSoon: "更多新闻即将到来。",
      prevPage: "上一页",
      nextPage: "下一页",
      pageN: "第 {n} 页",
      filterByDate: "按日期筛选",
      trending: "热门",
      updated: "更新于 {time} · 每 15 分钟刷新",
      prevMonth: "上个月",
      nextMonth: "下个月",
      clearFilter: "清除筛选",
      today: "今天",
      back: "返回新闻",
      aiSummary: "AI 摘要",
      generating: "正在阅读文章并撰写摘要…",
      summaryFailed: "无法生成摘要。",
      readOriginal: "阅读原文",
      readFull: "阅读全文",
      basisExcerpt: "根据发布方的摘录生成：无法打开全文。",
      basisHeadline: "无法打开这篇文章，因此没有 AI 摘要。",
      loadFailed: "无法加载新闻。",
      justNow: "刚刚",
      preparing: "正在为对话准备文章…",
      askPrompt: "请详细介绍这条新闻以及它为什么重要。\n\n标题：{title}\n来源：{source}（{date}）\n摘要：{summary}\n链接：{url}",
      keyPoints: "要点",
      translation: "译文",
      basisArticle: "由 AI 根据 {site} 上的全文生成摘要。",
      translatedFrom: "译自{language}。",
      aiCaution: "AI 可能出错。重要信息请核对原文。",
      showSources: "显示每个要点的出处",
      hideSources: "隐藏出处",
      fromArticle: "原文摘录",
      unchecked: "部分要点无法在原文中找到对应内容，已被删除。请先阅读原文再引用此摘要。",
      alsoReported: "其他媒体报道",
      askAboutNews: "向 AI 询问这条新闻",
      readOriginalShort: "阅读原文",
      share: "分享",
      linkCopied: "链接已复制",
      shareFailed: "无法分享这条新闻。",
      fullArticle: "全文",
      openingNote: "这是文章的开头部分。全文请见 {source}。",
      continueReading: "在 {source} 继续阅读",
      noOpening: "此处无法显示文章内容。请在 {source} 阅读。",
      relatedNews: "相关新闻",
      viewAll: "查看全部",
      photoCredit: "图片：{source}",
      video: "视频",
      videoCredit: "视频：{source}",
      moreVideos: "文章中的其他视频",
      categories: {
        general: "综合",
        politics: "政治",
        business: "商业",
        startups: "初创企业",
        technology: "科技",
        agriculture: "农业",
        sports: "体育",
        health: "健康",
        education: "教育",
        environment: "环境",
        culture: "文化",
        world: "国际",
        region: "区域",
        government: "政府",
      },
      regions: { Cambodia: "柬埔寨", World: "国际" },
    },
  },
};
