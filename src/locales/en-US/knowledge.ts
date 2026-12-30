import { metadata } from './metadata'
import knowledgeLogs from './knowledge-logs'
import { chunkTags } from './chunk-tags'
import { compilation } from './compilation'
export default {
  knowledge: {
    compilation,
    library: {
      title: 'From existing files',
      hint: 'Add files to “{{name}}”. Existing links to other knowledge bases are kept.',
      root: 'My files',
      datasets: 'Knowledge base files',
      up: 'Parent folder',
      choose: 'Choose a destination',
      confirm: 'Move “{{name}}” to the selected folder.',
      move: 'Move',
      moveFile: 'Move {{name}}',
      moved: 'File moved.',
      here: 'Move here',
      empty: 'No files on this page.',
      noFolders: 'No subfolders on this page.',
      linked: 'Already added',
      pending: 'Submitted',
      queued:
        'Request submitted. Refresh to check which files have been added.',
      add: 'Add ({{count}})',
      manage: 'Manage knowledge base links',
      manageFile: 'Manage links for {{name}}',
      links: 'Links',
      chooseFolder: 'Add all files in {{name}}',
      folderHint:
        'All files in the selected folders and their subfolders will be added. Existing links will stay in place.',
      review: 'Review link changes',
      selection: 'Linked and selected knowledge bases',
      search: 'Search knowledge bases',
      noMatches: 'No matching knowledge bases.',
      linkTarget: 'Link to {{name}}',
      adding: 'Add',
      removing: 'Remove',
      kept: 'Linked',
      apply: 'Apply changes',
      reviewCount: 'Review changes ({{count}})',
      impact:
        'Removing links will delete this document and its parsing results from the marked knowledge bases ({{count}}). The original file will stay in your library.',
      back: 'Back',
      saved: 'Knowledge base links updated.',
      reload: 'Check current links',
      checkAgain:
        'The changes could not be confirmed. Check the current links before trying again.',
      unavailable:
        'The file or its links are unavailable. Refresh the file list or check your access.',
      unselect: 'Deselect {{name}}',
    },
    nameValidation: {
      required: 'Knowledge base name is required',
      tooLong:
        'Name cannot exceed {{count}} UTF-8 bytes; Chinese characters and emoji use multiple bytes.',
    },
    common: {
      loading: 'Loading page',
      preparing: 'Preparing content.',
      cancel: 'Cancel',
      save: 'Save',
      refresh: 'Refresh',
      retry: 'Retry',
      emptyDescription: 'No description',
      documentsCount_one: '{{count}} document',
      documentsCount_other: '{{count}} documents',
      chunksCount: '{{count}} chunks',
      tokensCount: '{{count}} tokens',
      unsaved: {
        label: 'Unsaved changes',
        title: 'Discard unsaved changes?',
        keep: 'Keep editing',
        discard: 'Discard',
      },
    },
    nav: {
      compilation: 'Knowledge compilation',
      label: 'Knowledge navigation',
      documents: 'Documents',
      graph: 'Knowledge graph',
      search: 'Retrieval test',
      logs: 'Logs',
      settings: 'Settings',
      backToList: 'Back to knowledge bases',
      breadcrumbLabel: 'Chunk navigation',
      knowledge: 'Knowledge',
      chunks: 'Chunks',
      documentFallback: 'Document',
      allKnowledge: 'All knowledge bases',
      identity: 'Knowledge base',
    },
    shared: {
      knowledgeBaseSelector: {
        label: 'Knowledge base',
        placeholder: 'Select knowledge bases',
        searchPlaceholder: 'Search...',
        searching: 'Searching...',
        noResults: 'No matching knowledge bases',
        empty: 'No knowledge bases available',
        clear: 'Clear',
        close: 'Close',
      },
    },
    list: {
      title: 'Knowledge bases',
      searchPlaceholder: 'Search knowledge bases...',
      results_one: '{{count}} knowledge base',
      results_other: '{{count}} knowledge bases',
      loadingTitle: 'Loading knowledge bases',
      errorTitle: "Couldn't load knowledge bases",
      errorDescription: 'Check your connection and try again.',
      select: 'Select {{name}}',
      selectPage: 'Select all knowledge bases on this page',
      columns: {
        visibility: 'Visibility',
        content: 'Content and updates',
      },
      groupBy: {
        label: 'Group',
        content: 'By document status',
        permission: 'By visibility',
        none: 'No grouping',
      },
      groups: {
        empty: 'Empty',
        hasDocuments: 'Has documents',
        me: 'Only me',
        team: 'Team',
      },
      pageStats: {
        label: 'This page',
        knowledgeBases: 'Bases on this page',
        documents: 'Documents on this page',
        chunks: 'Chunks on this page',
      },
      rowActions: {
        open: 'Open',
        edit: 'Edit name and description',
        addDocuments: 'Add documents',
        addDocumentsTo: 'Add documents to {{name}}',
        searchTest: 'Retrieval test',
        searchTestFor: 'Retrieval test: {{name}}',
        more: 'More actions for {{name}}',
      },
      deleteDialog: {
        title: 'Delete knowledge base',
        namedDescription:
          'Delete "{{name}}"? Its documents and chunks are deleted too. This cannot be undone.',
        bulkDescription_one:
          'Delete the selected knowledge base? Its documents and chunks are deleted too. This cannot be undone.',
        bulkDescription_other:
          'Delete the {{count}} selected knowledge bases? Their documents and chunks are deleted too. This cannot be undone.',
      },
      actions: {
        create: 'Create knowledge base',
        delete: 'Delete',
        settings: 'Settings',
      },
      createCard: 'Add documents right after',
      stats: {
        totalDocuments: 'Documents',
        totalChunks: 'Chunks',
      },
      health: {
        running: '{{count}} in progress',
        failed: '{{count}} failed',
        openRunning_one: 'Show {{count}} document in progress in {{name}}',
        openRunning_other: 'Show {{count}} documents in progress in {{name}}',
        openFailed_one: 'Show {{count}} failed document in {{name}}',
        openFailed_other: 'Show {{count}} failed documents in {{name}}',
        summary: '{{done}} of {{total}} documents ready',
      },
      timeFormat: {
        label: 'Time format',
        detailed: 'Detailed',
        compact: 'Compact',
        relative: 'Relative',
      },
      sort: {
        updatedDesc: 'Recently updated first',
        updatedAsc: 'Least recently updated first',
        asc: 'Ascending',
        desc: 'Descending',
      },
      empty: {
        clearSearch: 'Clear search',
        title: 'No knowledge bases yet',
        description: 'Create your first knowledge base to get started.',
        filteredTitle: 'No matching knowledge bases',
        filteredDescription: 'Adjust the search query or filters.',
        startTitle: 'Build a knowledge base so every answer has a source',
        startDescription:
          'Uploaded documents are parsed, chunked and embedded automatically. Ask in chat later and trace every claim back to the original.',
        uploadTitle: 'Upload files',
        uploadDescription:
          'Create a base, then upload PDF, Word, Excel, PPT or Markdown. Parsing starts on upload.',
        uploadCta: 'Start',
        sourceTitle: 'Connect a data source',
        sourceDescription:
          'Set up websites, object storage or existing systems in settings, then link them to a base for scheduled sync.',
        sourceCta: 'Manage data sources',
      },
      pagination: {
        previous: 'Previous',
        next: 'Next',
      },
      table: {
        name: 'Name',
        status: 'Status',
        documents: 'Documents',
        chunks: 'Chunks',
        updatedAt: 'Updated',
        actions: 'Actions',
      },
      notifications: {
        deleteSuccessTitle: 'Deleted',
        deleteSuccessMessage: 'Knowledge base deleted.',
        deleteErrorTitle: 'Delete failed',
        deleteErrorMessage:
          'An error occurred while deleting the knowledge base.',
        bulkDeleteSuccessTitle: 'Deleted',
        bulkDeleteSuccessMessage: '{{count}} knowledge bases deleted.',
        bulkDeleteErrorTitle: 'Bulk delete failed',
      },
      quickEdit: {
        title: 'Edit knowledge base',
        actions: {
          cancel: 'Cancel',
          save: 'Save',
        },
        fields: {
          name: 'Knowledge base name',
          namePlaceholder: 'Example: my_knowledge_base',
          nameTooltip:
            'Supports Chinese, spaces and punctuation. Maximum 128 UTF-8 bytes.',
          nameRule:
            'Supports Chinese, spaces and punctuation. Maximum 128 UTF-8 bytes.',
          description: 'Description',
          descriptionPlaceholder: 'Enter a knowledge base description',
        },
        validation: {
          title: 'Validation failed',
          nameRequired: 'Knowledge base name is required',
        },
        success: {
          title: 'Updated',
          message: 'Knowledge base updated.',
        },
        errors: {
          title: 'Update failed',
          generic: 'An error occurred while updating the knowledge base.',
          nameType: 'Knowledge base name must be a string.',
          duplicateName:
            'A knowledge base with this name already exists. Use another name.',
          tenantNotFound: 'User information was not found. Sign in again.',
        },
      },
    },
    detail: {
      errorTitle: "Couldn't load this knowledge base",
      errorDescription: "It may have been deleted, or you don't have access.",
    },
    create: {
      title: 'Create knowledge base',
      description:
        'Add files to get started, or create an empty knowledge base first.',
      actions: {
        back: 'Back',
        create: 'Create',
        submit: 'Create knowledge base',
        creating: 'Creating…',
        createAndUpload_one: 'Create and upload {{count}} file',
        createAndUpload_other: 'Create and upload {{count}} files',
      },
      fields: {
        name: 'Knowledge base name',
        namePlaceholder: 'For example: Product manuals',
        description: 'Description',
        descriptionPlaceholder: 'What it holds and what it is for',
        descriptionAfterCreate:
          'You can add a description in Settings after creating the knowledge base.',
        language: 'Language',
        languageHint:
          'The main language of your documents. It affects how words are recognized and found.',
        languagePlaceholder: 'Select a language',
        permission: 'Permission',
        nameFromFile: 'Taken from the first file. You can change it.',
        embeddingModel: 'Embedding model',
        embeddingModelHint:
          'Turns content into vectors that can be searched. Once there is content, only a compatible model can replace it.',
        embeddingModelPlaceholder: 'Select an embedding model',
        missingBothDefaults:
          'This workspace has no default chat or embedding model. You can choose an embedding model here.',
        missingEmbeddingDefault:
          'This workspace has no default embedding model. You can choose one here.',
        missingChatDefault:
          'This workspace has no default chat model. You can still create the knowledge base.',
        manageModelDefaults: 'Model settings',
        modelDefaultsUnavailable: 'Could not load the default models.',
        embeddingModelDefaultHint:
          'This is your workspace’s default model. Once there is content, only a compatible model can replace it.',
      },
      files: {
        label: 'Files',
        title: 'Drop files here, or click to choose',
        description:
          'Optional. PDF, Word, Excel, PPT, Markdown, images, audio and video, up to {{limit}} files at a time and 1 GB each.',
        drop: 'Drop to add',
      },
      options: {
        language: {
          Chinese: 'Chinese',
          English: 'English',
          Japanese: 'Japanese',
          Korean: 'Korean',
          Dutch: 'Dutch',
        },
        permission: {
          me: 'Only me',
          team: 'Team visible',
        },
      },
      validation: {
        title: 'Validation failed',
        nameRequired: 'Knowledge base name is required',
        embeddingRequired: 'Select an embedding model',
      },
      success: {
        title: 'Created',
        message: 'Knowledge base created.',
        away: 'The knowledge base “{{name}}” is ready',
        open: 'Open',
      },
      leave: {
        title: 'Leave without creating it?',
        description: 'The files you chose and what you typed will not be kept.',
        stay: 'Keep going',
        confirm: 'Leave',
      },
      errors: {
        title: 'Create failed',
        generic: 'An error occurred while creating the knowledge base.',
        nameType: 'Knowledge base name must be a string.',
        nameTooLong: 'Knowledge base name is too long. Use a shorter name.',
        nameExists:
          'This knowledge base name already exists. Use another name.',
        tenantMissing: 'User information was not found. Sign in again.',
        parserMissing:
          'System configuration error: parser configuration is missing.',
        integrity: 'Database constraint error. Check required fields.',
      },
    },
    settings: {
      validation: {
        parserRequired: 'Select a builtin parser',
        pipelineRequired: 'Select a valid data pipeline',
      },
      title: 'Knowledge settings',
      description: 'Configure parsing methods and options.',
      discardDescription: 'The settings go back to what was last saved.',
      leave: {
        title: 'You have unsaved settings',
        description: 'Changes that are not saved are lost if you leave now.',
        confirm: 'Leave without saving',
      },
      chunkingNote: {
        title: 'The new chunking settings apply to documents added from now on',
        description_one:
          '{{count}} existing document keeps its own settings. You can change them on the documents page.',
        description_other:
          '{{count}} existing documents keep their own settings. You can change them on the documents page.',
        link: 'Go to documents',
        dismiss: 'Dismiss',
      },
      missingTitle: 'Knowledge base not found',
      missingDescription:
        'This knowledge base may have been deleted or you may not have access.',
      backToList: 'Back to knowledge bases',
      validationTitle: 'Validation failed',
      emptyName: 'Knowledge base name is required',
      successTitle: 'Updated',
      successMessage: 'Knowledge settings were updated.',
      errorTitle: 'Update failed',
      errorMessage: 'An error occurred while updating knowledge settings.',
      embeddingIncompatible:
        'The selected model is incompatible with existing chunks. Choose another model or reparse the documents.',
      formLabel: 'Settings form',
      sections: {
        index: 'Settings sections',
        basic: 'Basics',
        basicNote: 'Its name, what it holds and who can use it',
        parsing: 'Parsing',
        parsingNote: 'How documents are split into chunks that can be searched',
        retrieval: 'Retrieval',
        retrievalNote:
          'Which models are used and how relevant content is found',
      },
      help: {
        more: 'Learn more',
        moreAbout: 'Learn more: {{field}}',
      },
      advanced: {
        title: 'Advanced options',
        changed_one: '{{count}} differs from the default: {{names}}',
        changed_other: '{{count}} differ from the default: {{names}}',
        unchanged: 'All at their defaults',
      },
      fields: {
        avatar: 'Knowledge avatar',
        uploadAvatar: 'Upload avatar',
        avatarTip: 'JPG or PNG, ideally 128 × 128 px',
        name: 'Knowledge base name',
        namePlaceholder: 'Enter a knowledge base name',
        permission: 'Access permission',
        permissionHint:
          'Team members can edit shared knowledge bases. Only the owner can change access.',
        description: 'Description',
        descriptionPlaceholder: 'Enter a knowledge base description',
        embeddingModel: 'Embedding model',
        embeddingModelHint:
          'Once there is content, only a compatible model can replace it',
        globalIndexModel: 'Global index model',
        globalIndexModelHint: 'Writes the knowledge graph and RAPTOR summaries',
        globalIndexModelTip:
          'Used for RAPTOR and knowledge graph generation in subsequent tasks. Existing documents retain their saved parsing model.',
        documentParserModel: 'Document parsing model',
        documentParserModelHint:
          'The chat model used while parsing this document',
        documentParserModelTip:
          'The model saved for this document, used by parsing steps that require a chat model. Changing only the model retains existing parsing results; reparse to apply it to existing content. Dataset-level RAPTOR and knowledge graph tasks use the global index model.',
        parserModelDefault: 'Not specified; use the tenant default at runtime',
        parserModelSavedTip:
          'Saved models are retained and may come from the tenant default at creation. Changing the tenant default does not replace this value. Saving does not reparse content.',
        embeddingModelTooltip:
          'The default embedding model used by this knowledge base. Changing the model checks compatibility with existing chunk vectors before saving. Existing vectors are not rebuilt.',
        embeddingModelPlaceholder: 'Select an embedding model',
        loading: 'Loading...',
        pageRank: 'PageRank weight',
        pageRankHint:
          'The higher the number, the higher content from here is ranked',
        pageRankTooltip:
          'Set a higher PageRank score for a specific knowledge base. Matching chunks from that knowledge base will receive this score in hybrid similarity ranking.',
        parseType: 'Parse type',
        chunkMethod: 'Chunk method',
        chunkMethodHint:
          'Pick the kind closest to your documents. Each box in a picture becomes one chunk.',
        pipeline: 'Data pipeline',
        pipelineTooltip:
          'Runs documents through a pipeline you have built, with your own steps for parsing, cleaning and chunking.',
        pipelinePlaceholder: 'Select a data pipeline',
        pipelineEmpty: 'No data pipelines available',
        pipelineParameters: 'Pipeline parameters',
        documentPipelineReadOnly:
          'This built-in pipeline cannot change {{fields}} for this document. Restore these fields to save your other edits.',
        documentPipelineParametersHint:
          'These settings apply only to this document the next time it is parsed. The shared pipeline stays unchanged.',
        pipelineParametersHint:
          'These settings apply to new documents in this knowledge base. They do not change the shared pipeline.',
        pipelineFilenameWeight: 'Filename embedding weight',
        pipelineRemoveToc: 'Remove table of contents',
        pipelineRemoveHeaders: 'Remove headers and footers',
        pipelineParametersError:
          'Unable to load the selected pipeline. Retry to edit its settings.',
        pipelineParametersEmpty:
          'This pipeline has no adjustable parsing parameters.',
        createFromScratch: 'Create a data pipeline',
        layoutParser: 'PDF parser',
        layoutParserHint: 'For PDF files only, other formats are not affected',
        layoutParserTooltip:
          'Use a visual model to analyze PDF layouts, identify document structure, and locate titles, text blocks, images, and tables. Plain text only extracts PDF text. This option only applies to PDF documents.',
        layoutParserPlaceholder: 'Select a parser',
        maxToken: 'Recommended chunk size',
        maxTokenHint:
          'In tokens. Larger keeps more context, smaller matches more precisely',
        maxTokenTooltip:
          'Recommended token threshold for generated chunks. Short segments are merged with following segments until the next merge would exceed this threshold.',
        delimiter: 'Text segmentation delimiter',
        delimiterPreview: 'Delimiter preview',
        delimiterPreviewEmpty: 'No delimiters entered.',
        delimiterHint: 'Text is split at these characters, \\n is a line break',
        delimiterTooltip:
          'Each character is a delimiter. Use backticks to group characters. For example, \\n`##`; splits at a line break, ## or a semicolon.',
        autoKeywords: 'Auto keyword extraction',
        autoKeywordsHint: 'Keywords to add to each chunk, 0 for none',
        autoKeywordsTooltip:
          'Extract N keywords from each chunk to improve query precision. This consumes additional tokens.',
        autoQuestions: 'Auto question extraction',
        autoQuestionsHint: 'Questions each chunk can answer, 0 for none',
        autoQuestionsTooltip:
          'Use the default chat model to extract N questions from each chunk and improve ranking. This consumes additional tokens.',
        html4excel: 'Convert table to HTML',
        html4excelHint: 'Keeps the table structure and splits by row count',
        tocExtraction: 'TOC enhancement',
        tocExtractionHint:
          'Uses the table of contents to find the right section',
        tocExtractionTooltip:
          'Generate hierarchical table-of-contents information for existing chunks. During retrieval, TOC enhancement helps the system locate relevant chunks.',
        imageTableContext: 'Image and table context window',
        imageTableContextHint:
          'Tokens of nearby text kept with an image or table, 0 for none',
        imageTableContextTooltip:
          'Capture N tokens of surrounding text above and below images and tables to provide richer chunk context. Set to 0 to disable.',
        parserType: 'Parser type',
        parserTypePlaceholder: 'Select a parser type',
        mineruOptions: 'MinerU options',
        mineruParseMethod: 'Parse method',
        mineruParseMethodHint:
          'auto decides, txt takes the text as it is, ocr reads it from the page image',
        mineruParseMethodPlaceholder: 'Select a parse method',
        mineruLanguage: 'OCR language',
        mineruLanguagePlaceholder: 'Select a language',
        mineruFormula: 'Formula recognition',
        mineruFormulaHint: 'May be inaccurate for Cyrillic documents',
        mineruTable: 'Table recognition',
        builtInMetadata: 'Built-in metadata',
        parseTime: 'Parsing time',
        builtInMetadataHint:
          'Parsing writes these fields without an AI model and replaces any existing values with the same names.',
        autoMetadata: 'Auto metadata',
        autoMetadataHint:
          'Fills in the file name, time and more while parsing. AI can extract fields of your own.',
        settings: 'Settings',
        childrenChunks: 'Use child chunks for retrieval',
        childrenChunksHint:
          'Matches with small chunks and returns the large one around them',
        childrenChunksTooltip:
          'When enabled, the system splits parent chunks into child chunks with the child delimiter. Retrieval matches child chunks but returns the corresponding parent chunk.',
        childDelimiter: 'Child delimiter',
        childDelimiterHint:
          'Large chunks are split into small ones at these characters',
        childDelimiterTooltip:
          'Use \\n for a line break or \\t for a tab. To split at a sequence such as ##, enter `##`.',
        overlappedPercent: 'Overlap percentage',
        overlappedPercentHint:
          'Text shared by neighbouring chunks, so that no sentence is cut off',
        overlappedPercentTooltip:
          'Overlap ratio between adjacent chunks. Higher overlap can preserve more context but increases storage and processing cost.',
        tagSet: 'Tag set',
        tagSetHint:
          'Tags every chunk, and ranks content with matching tags higher',
        tagSetTooltip1:
          'Select one or more tag sets or tag knowledge bases to tag each chunk in this knowledge base.',
        tagSetTooltip2:
          'Tag knowledge bases must be created with the Tag parser.',
        tagSetPlaceholder: 'Select tag knowledge bases',
        tagSetSearchPlaceholder: 'Search knowledge bases...',
        tagSetEmpty: 'No tag knowledge bases available',
        tagSetTip:
          'There are no tag sets yet. Create a knowledge base with the Tag method first.',
      },
      options: {
        permission: {
          me: 'Only me',
          team: 'Team visible',
        },
        layoutParser: {
          plainText: 'Plain text',
        },
        parseType: {
          builtin: 'Built-in method',
          manual: 'Data pipeline',
        },
        raptorScope: {
          dataset: 'Entire knowledge base',
          file: 'Single file',
        },
      },
      pdfParser: {
        groups: {
          builtin: 'Built-in',
          ocr: 'Configured OCR models',
          vision: 'Configured vision models',
        },
        experimental: 'Experimental',
        search: 'Search PDF parsers…',
        noMatches: 'No matching PDF parsers',
        loading:
          'Checking configured models… Built-in parsers remain available.',
        loadError:
          'Could not check model availability. Built-in parsers remain available.',
        retry: 'Retry',
        empty:
          'No enabled OCR or vision models compatible with PDF parsing are configured.',
        configure: 'Configure models',
        scope:
          'Applies to PDFs only. Image files use built-in OCR and the tenant’s default vision model.',
        costHint:
          'Model-based PDF parsing is experimental. Vision models can charge for each page/image and OCR services may charge per request.',
        savedGroup: 'Saved selection',
        savedUnavailable:
          'The saved parser is unavailable or its availability cannot be verified. Its value is kept until you choose a replacement.',
        savedUnverified:
          'The saved parser could not be checked. Its value is kept until you choose a replacement.',
      },
      parsers: {
        unlisted:
          'This knowledge base uses “{{name}}”, which is no longer offered. It is kept until you choose another method.',
        naive: {
          kind: 'Everyday documents',
          cut: 'Paragraphs merged up to a set length',
        },
        paper: {
          kind: 'Research articles',
          cut: 'Split by section, the abstract stays whole',
        },
        presentation: {
          kind: 'Slide decks',
          cut: 'One chunk per slide',
        },
        table: {
          kind: 'Rows of data',
          cut: 'One chunk per row, with its column names',
        },
        qa: {
          kind: 'Question pairs',
          cut: 'One chunk per question and its answer',
        },
        book: {
          kind: 'Long reads',
          cut: 'Split at the chapter headings',
        },
        manual: {
          kind: 'Product guides',
          cut: 'Split by section, figures stay whole',
        },
        laws: {
          kind: 'Regulations',
          cut: 'One chunk per article, with the headings above it',
        },
        resume: {
          kind: 'Job applications',
          cut: 'Reads out names, experience and skills',
        },
        picture: {
          kind: 'Photos and scans',
          cut: 'One chunk per image, from the text in it',
        },
        audio: {
          kind: 'Recordings',
          cut: 'Transcribed, one chunk per file',
        },
        email: {
          kind: 'Messages',
          cut: 'Body and attachments are split separately',
        },
        one: {
          kind: 'Short texts',
          cut: 'The whole file as one chunk',
        },
        knowledge_graph: {
          kind: 'Graph sources',
          cut: 'Larger chunks, for finding entities',
        },
        tag: {
          kind: 'Label lists',
          cut: 'One chunk per row: a description and its tags',
        },
      },
      parserDescription: {
        supportedFormats: 'Supported formats: ',
        examples: 'How it works, with examples',
        exampleAlt: 'Example {{index}}',
        details: {
          naive: {
            description:
              'The page layout is analyzed first to break the text into short segments. Neighbouring segments are then merged until the next one would exceed the chunk size.',
            supportedFormats:
              'MD, MDX, DOCX, XLSX, XLS, PPT, PDF, TXT, JPEG, JPG, PNG, TIF, GIF, CSV, JSON, EML, HTML',
          },
          paper: {
            description:
              'The text is split by sections such as Abstract, 1.1 and 1.2, so an answer can draw on a complete section. Chunks are larger, which uses more tokens in a chat.',
            supportedFormats: 'PDF',
          },
          presentation: {
            description:
              'Each page becomes one chunk, and a thumbnail of the page is kept.',
            supportedFormats: 'PDF, PPTX',
          },
          table: {
            description:
              'Each row becomes one chunk.\n\n• The first row must hold the column names\n• Column names should be meaningful, so that the model understands them\n• Separate synonyms with a slash, and put possible values in square brackets\n• In CSV or TXT files, separate the columns with a TAB',
            supportedFormats: 'XLSX, CSV, TXT',
          },
          qa: {
            description:
              'Each question and its answer become one chunk. Rows that do not follow the format are skipped.\n\n• Excel: two columns without a header, questions first, then answers; several sheets are fine\n• CSV or TXT: UTF-8, with a TAB between question and answer',
            supportedFormats: 'Excel, CSV, TXT',
          },
          book: {
            description:
              'For very long documents, split at the chapter headings. For PDFs you can set a page range for each book on the documents page, to skip what you do not need and parse faster.',
            supportedFormats: 'DOCX, PDF, TXT',
          },
          manual: {
            description:
              'For manuals with several levels of headings. The text is split at the lowest level, and figures and tables stay with their section, so chunks can be large.',
            supportedFormats: 'PDF',
          },
          laws: {
            description:
              'Each article becomes one chunk, together with the headings of the part and chapter it belongs to.',
            supportedFormats: 'DOCX, PDF, TXT',
          },
          resume: {
            description:
              'Resumes are not split by length. Whatever their layout, they are turned into structured details such as name, experience and skills, so you can ask things like “Which candidates know Python?”.',
            supportedFormats: 'DOCX, PDF, TXT',
          },
          picture: {
            description:
              'The text in each image is read, and each image becomes one chunk. Works for scans, photos and charts.',
            supportedFormats: 'JPEG, JPG, PNG, TIF, GIF, PDF',
          },
          audio: {
            description:
              'Recordings are transcribed, and each file becomes one chunk. Works for meetings, interviews and podcasts.',
            supportedFormats: 'MP3, WAV, M4A, FLAC',
          },
          email: {
            description:
              'Sender, recipients and subject are recognized, and the body and attachments are split separately. Works for mail archives.',
            supportedFormats: 'EML, MSG, MBOX',
          },
          one: {
            description:
              'The whole file is one chunk. Use it for texts that have to be read in full to be summarized, as long as they fit into the context of the chosen model.',
            supportedFormats: 'DOCX, EXCEL, PDF, TXT',
          },
          knowledge_graph: {
            description:
              'The text is cut into larger chunks, which makes it easier to extract entities and their relations for a knowledge graph.',
            supportedFormats: 'PDF, DOCX, TXT',
          },
          tag: {
            description:
              'Creates a tag set. Other knowledge bases can use it to tag their own chunks by similarity; the tag set itself is not searched.\n\n• Excel: two columns without a header, descriptions first, then tags\n• CSV or TXT: UTF-8, with a TAB between description and tags\n• Separate several tags with commas',
            supportedFormats: 'XLSX, CSV, TXT',
          },
        },
      },
      graphrag: {
        enable: 'Extract knowledge graph',
        enableHint:
          'Maps people, organizations and how they relate, for questions that span several places',
        enableTooltip:
          'The graph is built from every chunk in this knowledge base. This can use many tokens and take a long time.',
        entityTypes: 'Entity types',
        entityTypesHint:
          'What to look for, such as person, organization or location',
        method: 'Method',
        methodPlaceholder: 'Select a method',
        methodTooltipLight:
          'Entity and relation extraction prompts come from LightRAG, a simple and fast retrieval-augmented generation method.',
        methodTooltipGeneral:
          'Entity and relation extraction prompts come from Microsoft GraphRAG, a graph-based modular retrieval-augmented generation system.',
        methodTooltipNer:
          'Use local English or Chinese spaCy models for entities and sentence co-occurrence relations. Extraction needs no LLM; description summaries, entity resolution and community reports may still use one.',
        batchChunkTokenSize: 'Extraction batch tokens',
        batchChunkTokenSizeHint:
          'How much is sent to the model at a time, not used by NER',
        batchChunkTokenSizeTooltip:
          'Target tokens per LLM extraction batch. Source chunks remain whole when they exceed this target. NER processes each source chunk separately.',
        resolution: 'Entity resolution',
        resolutionHint:
          'Merges different spellings of the same thing for a more accurate graph',
        community: 'Community report generation',
        communityHint:
          'Writes a summary for each group of related entities, with extra model calls',
        methodHint: {
          light: 'Fast, uses fewer tokens',
          general: 'More detailed prompts, uses more tokens',
          ner: 'Finds entities locally, without calling a language model for extraction',
        },
      },
      raptor: {
        options: 'RAPTOR summaries',
        afterParsing: 'Run RAPTOR after parsing this document',
        enable: 'Improve retrieval with RAPTOR',
        enableHint:
          'Summarizes related content, for questions that draw on several places',
        enableTooltip:
          'The summaries are searched together with the original text, and writing them uses tokens. For existing documents, choose Generate > RAPTOR on the documents page.',
        scope: 'Generation scope',
        scopeHint:
          'Whether a summary covers one file or the entire knowledge base',
        prompt: 'Prompt',
        promptHint:
          'Tells the model how to summarize. {cluster_content} is replaced with the content',
        promptPlaceholder: 'Enter a summarization prompt',
        clusteringThreshold: 'Split percentile',
        clusteringThresholdHint:
          'The least similar neighbors split first. Higher values allow more potential splits.',
        clusteringRatio: 'Group ratio limit',
        clusteringRatioHint:
          'Limits groups per level. At 0.5, ten chunks form up to five groups. At 0, they form one.',
        defaultPrompt:
          'Write a short title on the first line and a summary below it. Keep the source language, facts and numbers.\n\n{cluster_content}',
        maxToken: 'Maximum summary tokens',
        maxTokenHint: 'Choose 512–2048 tokens per summary',
      },
      configuration: {
        selectParser: 'Choose a chunk method first',
        oneEmpty:
          'The whole document becomes one chunk. There is nothing to set up.',
        pictureEmpty:
          'Image parsing uses built-in OCR and the tenant’s default vision model when text is insufficient. The PDF parser selection does not affect images.',
        qaEmpty:
          'Each question and its answer become one chunk. There is nothing to set up.',
        resumeEmpty:
          'The details are read out in a fixed structure. There is nothing to set up.',
        table: {
          mode: 'Column mode',
          auto: 'Auto',
          manual: 'Manual',
          autoDescription:
            'All columns are included in indexed text and stored as metadata.',
          roles: 'Column roles',
          indexing: 'Indexing',
          metadata: 'Metadata',
          both: 'Both',
          description:
            'Indexing includes the column in vector and full-text search. Metadata stores it as a filterable attribute. Both does both.',
          empty:
            'Upload and parse a CSV or Excel file to configure column roles.',
          reparse: 'Re-parse existing documents for changes to take effect.',
        },
        tagEmpty:
          'Other knowledge bases use this tag set. There is nothing to set up.',
      },
    },
    uploads: {
      label: 'File uploads',
      running: 'Uploading',
      progress: '{{done}} of {{total}} done',
      done_one: '{{count}} file uploaded',
      done_other: '{{count}} files uploaded',
      failed_one: '{{count}} file was not uploaded',
      failed_other: '{{count}} files were not uploaded',
      cancelled: 'Upload cancelled',
      rejected_one: '{{count}} file was left out',
      rejected_other: '{{count}} files were left out',
      separator: ', ',
      more: ' and {{count}} more',
      cancel: 'Cancel upload',
      retry: 'Upload again',
      retryParse: 'Start parsing again',
      actionFor: '{{action}}: {{name}}',
      cancelAll: 'Cancel all',
      retryAll: 'Retry all',
      close: 'Close the upload list',
      status: {
        queued: 'Waiting',
        storing: 'Saving',
        done: 'Uploaded',
        failed: 'Not uploaded',
        cancelled: 'Cancelled',
      },
      reasons: {
        type: 'File type not supported: {{names}}',
        size: 'Larger than 1 GB: {{names}}',
        count: 'Up to {{limit}} files at a time: {{names}}',
        duplicate: 'Already on the list: {{names}}',
        unreadable: 'Could not be read: {{names}}',
      },
      errors: {
        failed: 'The upload was interrupted. You can upload the file again.',
        refused:
          'The knowledge base did not take this file. Check its content and format, then try again.',
        tooLarge: 'The file is larger than the server allows.',
        unconfirmed:
          'We could not confirm this upload. Check the document list before you try again.',
        parse: 'The file was uploaded, but parsing did not start.',
      },
      drop: {
        title: 'Drop to upload',
        into: 'Drop to upload to “{{name}}”',
        hint: 'Folders work too, up to {{limit}} files at a time',
      },
      toasts: {
        done_one: '{{count}} file uploaded to the knowledge base',
        done_other: '{{count}} files uploaded to the knowledge base',
        failed_one:
          '{{count}} file was not uploaded. Go back to the knowledge base to try again.',
        failed_other:
          '{{count}} files were not uploaded. Go back to the knowledge base to try again.',
        parseFailed_one:
          'Parsing did not start for {{count}} uploaded file. Go back to the knowledge base to try again.',
        parseFailed_other:
          'Parsing did not start for {{count}} uploaded files. Go back to the knowledge base to try again.',
      },
    },
    documents: {
      title: 'Documents',
      description: 'Manage documents, parsing tasks, and metadata.',
      searchPlaceholder: 'Search documents...',
      loadingTitle: 'Loading documents',
      errorTitle: "Couldn't load documents",
      errorDescription: 'Check your connection and try again.',
      emptyFilteredTitle: 'No matching documents',
      emptyFilteredDescription: 'Change the search or filters and try again.',
      clearFilters: 'Clear filters',
      selectDocument: 'Select {{name}}',
      configureParserFor:
        'Change the chunk method of {{name}} (currently {{parser}})',
      viewChunksCount_one: 'View its {{count}} chunk',
      viewChunksCount_other: 'View its {{count}} chunks',
      dropHint: {
        idle: 'Drop files or folders anywhere on this page, or click to choose. Parsing starts on upload.',
        formats: 'PDF, Word, Excel, PPT, Markdown and more',
      },
      statusSummary: {
        label: 'Parse status',
        item: '{{count}} {{status}}',
      },
      emptyStart: {
        uploadDescription:
          'PDF, Word, Excel, PPT or Markdown, or a whole folder at once',
        uploadCta: 'Choose files',
        webDescription: 'Enter a URL and keep the page text as a document',
        webCta: 'Enter a URL',
        sourceTitle: 'Link a data source',
        sourceDescription:
          'Link a configured data source in this base’s settings to sync documents on a schedule',
        sourceCta: 'Open settings',
      },
      sort: {
        newest: 'Newest uploads first',
        oldest: 'Oldest uploads first',
        name: 'Name',
        updated: 'Recently modified first',
      },
      inspector: {
        testRetrieval: 'Test retrieval in this document',
        title: 'Document details',
        chunksAndTokens: '{{chunks}} chunks · {{tokens}} tokens',
        editMetadata: 'Edit',
        parseLog: 'Parse log',
        noLog: 'No parse log yet',
        rename: 'Rename',
        download: 'Download',
        delete: 'Delete',
        tokens: 'Tokens',
        properties: 'Properties',
        uploadedOn: 'Uploaded {{date}}',
        chunkPreview: 'Chunk preview',
        allChunks_one: 'All {{count}} chunk',
        allChunks_other: 'All {{count}} chunks',
        chunkPage: 'p. {{page}}',
        chunkPreviewUnavailable:
          'Chunk preview is unavailable here. Open the chunk page instead.',
        earlierSteps_one: '{{count}} earlier step is in the full log',
        earlierSteps_other: '{{count}} earlier steps are in the full log',
        fullLog: 'Show full log',
      },
      manageMetadata: 'Manage metadata',
      import: 'Import documents',
      selectAll: 'Select all',
      totalDocuments: '{{count}} documents',
      emptyTitle: 'No documents',
      emptyDescription:
        'Upload files, import a webpage, or create a blank document.',
      addDocument: 'Add document',
      renameTitle: 'Rename document',
      newName: 'New name',
      newNamePlaceholder: 'Enter a new name',
      confirm: 'Confirm',
      deleteTitle: 'Confirm deletion',
      deleteDescription: 'Delete this document? This action cannot be undone.',
      bulkDeleteProcessing:
        'All selected documents are queued or parsing. Try again when processing finishes.',
      bulkDeletePartial_one:
        'Delete {{count}} document? {{skipped}} queued or parsing will stay selected.',
      bulkDeletePartial_other:
        'Delete {{count}} documents? {{skipped}} queued or parsing will stay selected.',
      bulkDeleteConfirm_one: 'Delete {{count}} selected document?',
      bulkDeleteConfirm_other: 'Delete {{count}} selected documents?',
      time: {
        justNow: 'Just now',
        todayAt: 'Today {{time}}',
        yesterdayAt: 'Yesterday {{time}}',
      },
      toasts: {
        parseStarted: 'Parsing requests confirmed for {{count}} documents.',
        parseStartError: 'Parsing was not confirmed. Refresh and retry.',
        parsePartial:
          'Parsing submission: {{successCount}} confirmed, {{errorCount}} failed or unconfirmed. Refresh and retry.',
        stopPartial:
          'Cancellation submission: {{successCount}} confirmed, {{errorCount}} failed or unconfirmed. Refresh and retry.',
        parseStopped:
          'Cancellation requests confirmed for {{count}} documents.',
        parseStopError: 'Failed to stop the task.',
        enableFailed:
          '“{{name}}” could not be enabled and is back to its previous state. Try again.',
        disableFailed:
          '“{{name}}” could not be disabled and is back to its previous state. Try again.',
        documentEnabled: 'Document enabled.',
        documentDisabled: 'Document disabled.',
        bulkEnablePartial:
          'Enable result: {{successCount}} confirmed, {{errorCount}} failed or unconfirmed. Refresh and retry.',
        bulkEnableSuccess_one: 'Enabled {{count}} document.',
        bulkEnableSuccess_other: 'Enabled {{count}} documents.',
        bulkEnableError: 'Failed to enable documents. Try again.',
        bulkDisablePartial:
          'Disable result: {{successCount}} confirmed, {{errorCount}} failed or unconfirmed. Refresh and retry.',
        bulkDisableSuccess_one: 'Disabled {{count}} document.',
        bulkDisableSuccess_other: 'Disabled {{count}} documents.',
        bulkDisableError: 'Failed to disable documents. Try again.',
        renameSuccess: 'Document renamed.',
        renameError: 'Failed to rename. Try again.',
        downloadError: 'Download failed. Try again.',
        deleteSuccess_one: 'Deleted {{count}} document.',
        deleteSuccess_other: 'Deleted {{count}} documents.',
        deleteError: 'Delete failed. Try again.',
      },
      upload: {
        inheritTableConfig: 'Use knowledge base column settings',
        tableHeadersFailed:
          'Could not read unique column names. Use knowledge base settings or automatic mode.',
        readingTableHeaders: 'Reading column names…',
        tableHeadersScope:
          'Column roles apply to this file. Excel column names come from the first worksheet.',
        title: 'Upload documents',
        description:
          'Supports PDF, Word, Excel, PPT, Markdown, code files, images, audio, video, and more. Each file can be up to <strong>1GB</strong>; select up to <strong>32</strong> files per batch.',
        fileTab: 'File upload',
        folderTab: 'Folder upload',
        dropActiveTitle: 'Release files to upload',
        fileDropTitle: 'Click or drag files here to upload',
        folderDropTitle: 'Click to select a folder',
        folderDropDescription: 'Select a folder and upload all included files.',
        selectFile: 'Select files',
        selectFolder: 'Select folder',
        selectedFiles: '{{count}} files selected',
        clearAll: 'Clear all',
        totalSize: 'Total size:',
        remainingFiles: '{{count}} more files can be added',
        removeFile: 'Remove file',
        parseOnUpload: 'Parse after upload',
        parseOnUploadDescription:
          'Automatically start parsing documents after upload succeeds.',
        uploadCount_one: 'Upload {{count}} file',
        uploadCount_other: 'Upload {{count}} files',
      },
      previousPage: 'Previous',
      nextPage: 'Next',
      filter: 'Filter',
      filterSearchPlaceholder: 'Search {{label}}...',
      clear: 'Clear',
      unknown: 'Unknown',
      defaultParser: 'Default',
      parserNames: {
        naive: 'General',
        qa: 'Q&A',
        resume: 'Resume',
        manual: 'Manual',
        table: 'Table',
        paper: 'Paper',
        book: 'Book',
        laws: 'Laws',
        presentation: 'Presentation',
        picture: 'Picture',
        one: 'One',
        audio: 'Audio',
        email: 'Email',
        tag: 'Tag',
        knowledge_graph: 'Knowledge Graph',
      },
      configureParser: 'Configure parser',
      table: {
        fileType: 'File type',
        fileName: 'File name',
        size: 'Size',
        chunks: 'Chunks',
        parser: 'Parser',
        metadata: 'Metadata',
        enabled: 'Enabled',
        retrieval: 'Retrieval',
        taskStatus: 'Task status',
        createdAt: 'Created at',
        actions: 'Actions',
      },
      filters: {
        optionCount: '{{label}} ({{count}})',
        system: 'System fields',
        fileType: 'File type',
        taskStatus: 'Task status',
        metadata: 'Metadata',
        noMetadata: 'No metadata',
        statusFallback: 'Status {{status}}',
      },
      taskStatus: {
        scheduled: 'Queued',
        runningPercent: 'Parsing {{percent}}%',
        unstart: 'Not started',
        running: 'Running',
        cancel: 'Cancelled',
        done: 'Completed',
        fail: 'Failed',
      },
      metadataCell: {
        notConfigured: 'No metadata configured',
        none: 'None',
      },
      actions: {
        reparse: 'Re-parse',
        viewChunks: 'View chunks',
        moreFor: 'More actions for {{name}}',
        withName: '{{action}}: {{name}}',
        viewDetail: 'View details',
        startParse: 'Start parsing',
        stopTask: 'Stop current task',
        rename: 'Rename document',
        download: 'Download document',
        delete: 'Delete document. This cannot be undone.',
        noDownloadPermission:
          'Contact an administrator for download permission.',
        enableDocument: 'Enable document',
        disableDocument: 'Disable document',
        syncing: 'Saving',
        retryParse: 'Retry',
        previewSource: 'Preview original',
      },
      bulkActions: {
        selected_one: '{{count}} document selected',
        selected_other: '{{count}} documents selected',
        enable: 'Enable',
        disable: 'Disable',
        startParse: 'Start parsing',
        stopTask: 'Stop task',
        delete: 'Delete',
        clearSelection: 'Clear selection',
      },
      generate: {
        button: 'Generate',
        tooltip: 'Generate knowledge graph / RAPTOR',
        disabledTooltip: 'Parse documents first to generate chunks.',
        tasksTitle: 'Generation tasks',
        viewLogs: 'View logs',
        viewResult: 'View result',
        deleteResult: 'Delete generated result',
        pause: 'Stop task',
        collapse: 'Collapse',
        expandLogs: 'Expand logs',
        deleteTitle: 'Delete {{label}} generated result',
        deleteDescription:
          'Delete the generated result for {{label}}? You will need to generate it again.',
        runSuccess: '{{label}} task started.',
        runError: 'Failed to start {{label}}.',
        pauseSuccess:
          'Stop requested for {{label}}. Waiting for the task to respond.',
        pauseError: 'Failed to pause {{label}}.',
        deleteSuccess: '{{label}} generated result deleted.',
        deleteError: 'Delete failed.',
        types: {
          graph: {
            label: 'Knowledge graph',
            description:
              'Merge the entities and relations compiled from each document into one knowledge graph.',
            requirement:
              'Compile documents with a knowledge graph template first. Only owners and admins can generate it.',
            deleteDescription:
              'Delete the knowledge graph of this knowledge base? Any graph left by the old GraphRAG is deleted too. What was compiled from each document stays.',
          },
          raptor: {
            label: 'RAPTOR',
            description:
              'Use hierarchical summary clustering to improve recall for complex questions.',
          },
        },
        status: {
          start: 'Not generated',
          running: 'Generating',
          completed: 'Completed',
          failed: 'Failed',
        },
        action: {
          start: 'Start generation',
          running: 'Pause',
          completed: 'Regenerate',
          failed: 'Retry',
        },
      },
      processLog: {
        title: 'File',
        fileType: 'File type',
        uploadedBy: 'Creator',
        fileName: 'File name',
        uploadDate: 'Upload date',
        fileSize: 'File size',
        processBeginAt: 'Started at',
        chunkNumber: 'Chunks',
        duration: 'Duration',
        status: 'Status',
        details: 'Details',
        close: 'Close',
      },
      reparse: {
        title: 'Start parsing',
        selected: '{{count}} documents selected',
        clearChunksTitle: 'Clear {{count}} existing chunks',
        clearChunksDescription:
          '{{count}} documents already have chunks. When selected, these chunks are cleared and the documents are parsed again.',
        applyMetadataTitle: 'Apply global auto metadata settings',
        applyMetadataDescription:
          'This knowledge base has {{count}} metadata fields configured. When selected, document metadata is extracted automatically.',
        metadataMissingWarning:
          'No metadata fields configured. Add them in knowledge settings first.',
        metadataOverwriteWarning:
          '{{count}} documents already have metadata. It will be extracted again.',
        defaultTip:
          'Documents will be parsed with the knowledge base default configuration.',
      },
      chunkMethodModal: {
        pipelineLabel: 'Pipeline',
        pipelineSearch: 'Search pipelines',
        pipelineLoading: 'Loading pipelines…',
        pipelineError: 'Could not load pipelines.',
        pipelineUnavailable:
          'The selected pipeline is unavailable. Its selection is retained.',
        pipelinePage: 'Page {{page}}',
        pipelinePageEmpty: 'No matching pipelines on this page.',
        untitledPipeline: 'Untitled pipeline',
        sourceParserHint:
          'This source type requires its automatic built-in parser.',
        permissionError: 'You do not have permission to save this document.',
        unavailableError: 'The document or pipeline is unavailable.',
        configurationError: 'Check the parser selection and configuration.',
        conflictError:
          'The document is running or changed during saving. Read its current state before trying again.',
        saveError:
          'Could not save the parser configuration. Your edits are retained.',
        unconfirmed:
          'The save outcome could not be confirmed. Your edits are retained. Check the document before submitting again.',
        parseMethod: 'Parse method',
        builtin: 'Built-in',
        selectPipeline: 'Select pipeline',
        parserPlaceholder: 'Select a parser',
        methodsFailed: 'Could not load chunk methods.',
        methodUnavailable:
          'Method {{method}} is unavailable for this selection.',
        parserEmpty: 'No matching parsers',
        pipelinePlaceholder: 'Select a pipeline',
        pipelineEmpty: 'No matching pipelines',
        pipelineTip:
          'Select a pipeline from the results to change the saved choice.',
        metadataTitle: 'Metadata generation settings',
        metadataDescription:
          'Configure fields and rules for automatic metadata extraction. Changes affect newly parsed documents.',
        metadataTodo: 'Metadata configuration is under development.',
      },
    },
    search: {
      topResults: 'Top results',
      candidateTotal: 'Candidate matches: {{count}}',
      title: 'Retrieval test',
      description: 'Test retrieval quality and tune query parameters.',
      sourceCount: 'Sources {{count}}',
      draftNotice:
        'Your edits are still a draft. Changing filters or settings reruns the last submitted query.',
      queryLabel: 'Test question',
      queryPlaceholder: 'Enter a question or text to retrieve...',
      searchShortcut: 'Enter to search, Shift+Enter for newline',
      startSearch: 'Start retrieval',
      settings: 'Settings',
      resultsTitle: 'Results',
      searching: 'Searching...',
      foundResults: '{{count}} relevant chunks found',
      source: 'Source',
      docFilter: 'Document filter',
      clear: 'Clear',
      all: 'All',
      startTitle: 'Start retrieval test',
      startDescription:
        'Ask a question a reader might have. Compare the returned passages with the source, then adjust the retrieval settings.',
      searchingDescription: 'Searching, please wait...',
      noResultsTitle: 'No relevant results',
      noResultsDescription:
        'The search succeeded with no matches for this document scope, metadata filter and similarity threshold. Adjust the filters, query or threshold.',
      querySummary: 'Query: {{query}}',
      thresholdSummary: 'Similarity threshold: {{value}}',
      totalResults: '{{count}} results',
      configTitle: 'Retrieval configuration',
      currentMode: 'Current mode: {{mode}}',
      applyConfig: 'Apply',
      previewTitle: 'Content preview',
      resultId: 'ID: {{id}}',
      beta: 'Beta',
      scoresLabel: 'Similarity scores',
      previewMode: 'Preview mode',
      raw: 'Raw',
      preview: 'Preview',
      charsCount: 'Characters: {{count}}',
      selectedDocsCount: '{{count}} documents selected',
      chunksCount: '{{count}} chunks',
      previousPage: 'Previous',
      nextPage: 'Next',
      chars: '{{count}} characters',
      similarity: 'Combined similarity',
      similarityShort: 'Combined',
      vector: 'Vector',
      text: 'Text',
      expand: 'Expand',
      fromDocument: 'From document',
      details: 'Details',
      scoreUnavailable: 'Unavailable',
      scoreUnavailableNote:
        '“Unavailable” means retrieval returned no valid score between 0% and 100%: the score is missing or invalid, or a ranking boost such as PageRank pushed it above 100%. It is not counted as 0, and results stay in the order returned by retrieval.',
      scope: {
        title: 'Scope of this request',
        allDocuments: 'Documents: entire knowledge base',
        documents: 'Documents ({{count}}): {{names}}',
        metadataDisabled: 'Metadata: filtering disabled',
        metadataAuto:
          'Metadata: conditions generated by the model from the query',
        metadataSemiAuto:
          'Metadata: model-generated conditions using these fields: {{fields}}',
        metadataManual: 'Metadata conditions ({{logic}}):',
        intersection: 'Document scope and metadata conditions are intersected.',
        clearDocuments: 'Clear document restriction',
        selectListed: 'Select listed documents',
        documentHelp:
          'Choose from the starting document and previous matches. Clearing the selection searches the entire knowledge base with your metadata filters.',
      },
      errors: {
        title: 'Search failed',
        scopeMismatch:
          'The returned passages fall outside the selected document scope. Check the source and retry.',
        reviewConfig: 'Review search settings',
        failed:
          'The search request did not complete. Check the filter settings and model availability, then retry.',
        access:
          'The selected knowledge base is inaccessible. Check your sign-in status and permissions.',
        network:
          'The connection failed or the request timed out. Please retry.',
        retry: 'Retry',
      },
      badges: {
        threshold: 'Threshold {{value}}',
        vectorWeight: 'Vector weight {{value}}',
        topK: 'Top-K {{value}}',
        keyword: 'Keyword boost',
        crossLanguages: '{{count}} cross-language',
        metadataAuto: 'Auto metadata filter',
        metadataSemiAuto: '{{count}} semi-auto fields',
        metadataManual: '{{count}} metadata filters',
      },
      config: {
        fallbackMode: 'Retrieval configuration',
        mode: 'Retrieval mode',
        textOnly:
          'This knowledge base has no embedding model. Retrieval uses full-text matching.',
        modeDescription: 'Choose the recall strategy for this retrieval task.',
        unavailable: 'Unavailable',
        vectorWeight: 'Vector weight',
        sparseWeight: 'Full-text weight (auto)',
        fusionTextWeight: 'Text weight',
        fusionVectorWeight: 'Vector weight (auto)',
        hybridWeightHint:
          'Vector weight + full-text weight = 1.00 (rounded to 2 decimals).',
        fusionWeightHint:
          'Text weight + vector weight = 1.00 (rounded to 2 decimals).',
        advanced: 'Advanced parameters',
        pageSize: 'Page size',
        similarityThreshold: 'Similarity threshold',
        similarityThresholdTooltip:
          'Chunks below this hybrid similarity are filtered out. RAGFlow default is 0.2.',
        vectorSimilarityWeight: 'Vector similarity weight',
        vectorSimilarityWeightTooltip:
          'Used to combine keyword similarity with vector similarity or rerank score.',
        topKTooltip:
          'Number of chunks initially recalled or sent into the rerank model.',
        highlight: 'Highlight matching text',
        keyword: 'Keyword boost',
        crossLanguage: 'Cross-language translation',
        languageCount: '{{count}} languages',
        languagePlaceholder: 'Select translation languages...',
        languageEmpty: 'No languages',
        languageHelp:
          'Translate the query into selected languages to improve matching for multilingual content.',
        manualMetadataEmpty:
          'This knowledge base has no metadata template configured. You can still enter field names manually.',
      },
      modes: {
        fusion: {
          label: 'Fusion retrieval',
          description:
            'Default mode using the traditional retrieval fusion strategy.',
        },
        sparse: {
          label: 'Sparse retrieval',
          description: 'Full-text retrieval based on keyword matching.',
        },
        hybrid: {
          label: 'Hybrid retrieval',
          description: 'Combine vector and full-text retrieval.',
        },
        dense: {
          label: 'Dense retrieval',
          description: 'Pure vector retrieval. Temporarily disabled.',
        },
      },
      rerank: {
        none: 'No reranking',
        providerOther: 'Other',
        label: 'Rerank model',
        loading: 'Loading rerank models...',
        tooltip:
          'Optional. Reranks initial retrieval results to improve quality.',
        placeholder: 'Select a rerank model',
        empty: 'No matching rerank models',
        loadError: 'Failed to load rerank models. Please try again.',
      },
      metadataFilter: {
        loadingFields: 'Loading document metadata fields…',
        fieldsError:
          'Document fields could not be loaded. Only available template fields are shown. Please retry.',
        validation: {
          manualRequired:
            'Add at least one complete metadata condition, or disable filtering.',
          incompleteManual:
            'Complete the field and value for every condition. Empty and not empty do not need a value.',
          semiAutoRequired:
            'Select at least one semi-auto metadata field, or disable filtering.',
          unsupportedOperator:
            'A filter operator is unsupported. Select another operator.',
        },
        label: 'Metadata filter',
        selectMode: 'Select filter mode',
        autoHelp:
          'The backend automatically generates metadata filters from the question. A default chat model is required.',
        semiAutoHelp:
          'Choose metadata fields that participate in automatic filter generation.',
        noFields: 'This knowledge base has no metadata fields configured.',
        logic: 'Condition logic:',
        and: 'AND',
        or: 'OR',
        selectField: 'Select field',
        fieldName: 'Field name',
        selectOperator: 'Select operator',
        inputValue: 'Enter value',
        addCondition: 'Add condition',
        autoOperator: 'Auto',
        modes: {
          disabled: 'Disabled',
          auto: 'Auto',
          semi_auto: 'Semi-auto',
          manual: 'Manual',
        },
        operators: {
          is: 'Equals',
          'not is': 'Does not equal',
          contains: 'Contains',
          'not contains': 'Does not contain',
          'start with': 'Starts with',
          'end with': 'Ends with',
          empty: 'Is empty',
          'not empty': 'Is not empty',
          '>': 'Greater than',
          '<': 'Less than',
          '≥': 'Greater than or equal',
          '≤': 'Less than or equal',
        },
      },
    },
    graph: {
      unnamed: 'Unnamed entity',
      loading: 'Loading knowledge graph…',
      errorTitle: 'Failed to load knowledge graph',
      emptyTitle: 'No knowledge graph data',
      emptyDescription:
        'Only older graphs are shown here. New knowledge graphs are generated and viewed under Compilation.',
      legacyNote:
        'This graph was generated by the old GraphRAG and is no longer updated.',
      openStructure: 'View the new knowledge graph',
      canvasLabel:
        'Knowledge graph: {{nodes}} entities, {{edges}} relations. Use the search or the entity list to go through them.',
      partial:
        'This is the main part of the graph: {{nodes}} entities and {{edges}} relations. The whole graph may be larger.',
      relationCount_one: '{{count}} relation',
      relationCount_other: '{{count}} relations',
      stats: {
        label: 'Graph size',
        nodesLabel: 'Entities',
        edgesLabel: 'Relations',
        shownNodesLabel: 'Entities shown',
        shownEdgesLabel: 'Relations shown',
      },
      controls: {
        zoomIn: 'Zoom in',
        zoomOut: 'Zoom out',
        fitView: 'Show everything',
        fullscreen: 'Fullscreen',
        exitFullscreen: 'Exit fullscreen',
      },
      search: {
        placeholder: 'Find an entity',
        suggestions: 'Best connected',
        empty: 'No entity name contains “{{query}}”',
        emptyPartial:
          'None of the entities shown has “{{query}}” in its name. It may be in the part of the graph that is not shown.',
      },
      legend: {
        title: 'Entity types',
        count_one: '{{count}} type',
        count_other: '{{count}} types',
        someShown: '{{count}} of {{total}} types',
        item_one: '{{type}}, {{count}} entity',
        item_other: '{{type}}, {{count}} entities',
        untyped: 'No type',
        showAll: 'Show all',
        hideAll: 'Hide all',
      },
      list: {
        title: 'Entities',
        open: 'Open the entity list',
        close: 'Close the entity list',
        name: 'Name',
        relations: 'Relations',
        someShown: '{{count}} of {{total}}',
        empty:
          'All types are hidden. Click a type in the legend to show it again.',
      },
      panel: {
        close: 'Close details',
        back: 'Back to the previous item',
        relation: 'Relation',
        relations: 'Relations',
        noRelations: 'It has no relations to other entities.',
        noShownRelations: 'None of its relations is in the part shown.',
        openRelation: 'View the relation with “{{name}}”',
        to: 'To',
        from: 'From',
        with: 'Related to',
        noDescription: 'No description.',
        moreDescriptions_one: 'Show {{count}} more description',
        moreDescriptions_other: 'Show {{count}} more descriptions',
        lessDescriptions: 'Show fewer descriptions',
        sources: 'Source documents',
        moreSources_one: 'Show {{count}} more document',
        moreSources_other: 'Show {{count}} more documents',
        missingSources_one:
          '{{count}} document was deleted or is not available to you',
        missingSources_other:
          '{{count}} documents were deleted or are not available to you',
        sourcesFailed: 'Could not load the document names.',
        raw: 'Raw data',
      },
    },
    logs: knowledgeLogs,
    metadata,
    preview: {
      fitWidth: 'Fit to width',
      readerTools: 'Reading tools',
      previousPage: 'Previous page',
      nextPage: 'Next page',
      pageInput: 'Page number, {{count}} in total',
      passage: {
        label: 'Cited passage',
        back: 'Back to the cited passage',
        previous: 'Previous match',
        next: 'Next match',
        position: 'Match {{index}} of {{count}}',
        found: 'Cited passage marked',
        missing:
          'The passage could not be found in the original. The whole document is shown.',
        format:
          'Passages cannot be marked in this format. The whole document is shown.',
        unread:
          'This passage could not be loaded, so its place is not marked. The whole document is shown.',
        saved: 'This is the passage as it was saved with the answer.',
        webSource: 'This source is a web page. Open it in a new tab.',
      },
      pageCount_one: '{{count}} page',
      pageCount_other: '{{count}} pages',
      loading: 'Loading...',
      loadFailed: 'Load failed',
      unknownError: 'Unknown error',
      openInNewWindow: 'Open in new window',
      download: 'Download',
      downloadFile: 'Download file',
      downloadDisabled: 'Contact an administrator for download permission.',
      documentPreview: 'Document preview',
      closePreview: 'Close preview',
      renderingPdf: 'Rendering PDF...',
      loadingPdf: 'Loading PDF...',
      pdfLoadFailed: 'PDF load failed',
      pdfLoadFailedWithStatus: 'PDF load failed: {{status}}',
      pdfRenderFailed: 'PDF render failed',
      pdfEmpty: 'PDF file is empty',
      authFailed: 'Authentication failed. Sign in again.',
      tryOpenInNewWindow: 'Try opening it in a new window.',
      loadingImage: 'Loading image...',
      imageLoadFailed: 'Image load failed',
      imageLoadFailedWithStatus: 'Image load failed: {{status}}',
      imagePreview: 'Image preview',
      zoomOut: 'Zoom out (-)',
      zoomIn: 'Zoom in (+)',
      rotate90: 'Rotate 90 degrees',
      reset: 'Reset',
      loadingVideo: 'Loading video...',
      videoLoadFailed: 'Video load failed',
      videoLoadFailedWithStatus: 'Video load failed: {{status}}',
      play: 'Play',
      pause: 'Pause',
      mute: 'Mute',
      unmute: 'Unmute',
      videoProgress: 'Video progress',
      loadingFile: 'Loading file...',
      fileLoadFailed: 'File load failed',
      fileLoadFailedWithStatus: 'File load failed: {{status}}',
      loadingDocument: 'Loading document...',
      documentLoadFailed: 'Document load failed',
      documentLoadFailedWithStatus: 'Document load failed: {{status}}',
      documentPreviewFailed: 'Document preview failed',
      wordUnsupportedTitle: 'This Word document cannot be previewed',
      wordUnsupportedDescription:
        'Mammoth only supports modern <code class="bg-fill-muted px-1 rounded">.docx</code> files.<br/>This file may be an older <code class="bg-fill-muted px-1 rounded">.doc</code> file.',
      loadingExcel: 'Loading Excel...',
      excelPreviewFailed: 'Excel preview failed',
      excelLoadFailedWithStatus: 'Excel load failed: {{status}}',
      loadingPpt: 'Loading PPT...',
      pptPreviewFailed: 'PPT preview failed',
      pptLoadFailedWithStatus: 'PPT load failed: {{status}}',
      slideCount: '{{count}} slides',
      loadingCsv: 'Loading CSV...',
      csvLoadFailed: 'CSV load failed',
      csvLoadFailedWithStatus: 'CSV load failed: {{status}}',
      csvEmpty: 'CSV data is empty',
      columnLabel: 'Column {{no}}',
      unsupported: 'This file type cannot be previewed online.',
      unsupportedWithDownload:
        'This file type cannot be previewed online. Download it to view.',
      fileTypes: {
        pdf: 'PDF document',
        image: 'Image',
        video: 'Video',
        docx: 'Word document',
        xlsx: 'Excel spreadsheet',
        txt: 'Text file',
        csv: 'CSV spreadsheet',
        unknown: 'File',
      },
      missingDocumentId:
        'The document ID is missing, so the document cannot be previewed.',
    },
    chunks: {
      tags: chunkTags,
      workspace: {
        documentDisabled:
          'This document is disabled. You can still edit chunks. Enable the document first to make its chunks searchable.',
        previewDisabled:
          'Source preview is unavailable while the document is disabled.',
        openDocuments: 'Open documents',
        source: 'Source preview',
        previewUnavailable:
          'The source document is currently unavailable. Try again or close the preview to keep reviewing chunks.',
        sourceTab: 'In source',
        configTab: 'Parser settings',
        panelLabel: 'Source and document information',
        closePanel: 'Close side panel',
      },
      pagination: {
        range: '{{start}}–{{end}} of {{total}} chunks',
        page: 'Page {{page}} of {{total}}',
        pageSize: 'Chunks per page',
      },
      errors: {
        toggleStatus: 'Failed to update chunk status. Try again.',
        create: 'Failed to create chunk. Try again.',
        save: 'Failed to save chunk. Try again.',
        delete: 'Failed to delete chunk. Try again.',
        bulkEnable:
          'Some changes could not be confirmed. Check which chunks are enabled before retrying.',
        bulkDisable:
          'Some changes could not be confirmed. Check which chunks are disabled before retrying.',
        bulkDelete: 'Failed to delete chunks. Try again.',
        saveMeta: 'Failed to save metadata. Try again.',
      },
      toolbar: {
        clearSearch: 'Clear search',
        displayMode: 'Text display',
        selectPage: 'Select page',
        selected: '{{count}} selected',
        clearSelection: 'Clear selection',
        updating: 'Updating…',
        showPreview: 'Show document preview',
        fullText: 'Full text',
        ellipsis: 'Summary',
        search: 'Search',
        closeSearch: 'Close search',
        searchPlaceholder: 'Search chunk content...',
        filter: 'Filter',
        filterAll: 'All',
        filterEnabled: 'Enabled',
        filterDisabled: 'Disabled',
        addChunk: 'Add chunk',
        selectAll: 'Select all',
        enable: 'Enable',
        disable: 'Disable',
        delete: 'Delete',
        totalChunks: '{{count}} chunks',
        searchSummary: '(Search: "{{keyword}}")',
        filterSummary: '(Filter: {{status}})',
        statusFilter: 'Status',
        selectedChunks_one: '{{count}} chunk selected',
        selectedChunks_other: '{{count}} chunks selected',
        searchHits_one: 'Search "{{keyword}}": {{count}} matching chunk',
        searchHits_other: 'Search "{{keyword}}": {{count}} matching chunks',
      },
      list: {
        inspectChunk: 'Inspect chunk #{{no}}',
        characters: '{{count}} characters',
        loading: 'Loading...',
        loadError: 'Failed to load chunks. Try again later.',
        retry: 'Retry',
        empty: 'No matching chunks',
        itemLabel: 'Chunk #{{no}}',
        added: 'Added chunk',
        selectChunk: 'Select chunk #{{no}}',
        pageSuffix: '· p.{{page}}',
        copyId: 'Copy chunk ID',
        copyIdTooltip: 'Copy full ID: {{id}}',
        copySuccess: 'Chunk ID copied',
        copyError: 'Copy failed',
        statusEnabled: 'Enabled',
        statusDisabled: 'Disabled',
        editChunk: 'Edit chunk',
        deleteChunk: 'Delete chunk',
        previewImage: 'Preview chunk image',
        thumbnailAlt: 'Chunk thumbnail',
        keywords: 'Keywords',
        questions: 'Questions',
        keywordsAndQuestions: 'Keywords and questions',
        pageLabel: 'p. {{page}}',
        slideLabel: 'Slide {{page}}',
        located: 'Located in source',
        previousPage: 'Previous',
        nextPage: 'Next',
        type: {
          image: 'Image',
          table: 'Table',
          text: 'Text',
        },
      },
      edit: {
        title: 'Edit chunk',
        fullIdTooltip: 'Full ID: {{id}}',
        content: 'Chunk content',
        edit: 'Edit',
        preview: 'Preview',
        contentPlaceholder: 'Enter chunk content...',
        image: 'Image',
        imageTooltip: 'Upload or replace the image for image chunks.',
        currentImageAlt: 'Chunk image',
        zoom: 'Zoom in',
        currentImage: 'Current image',
        viewLarge: 'View full image',
        uploadReplaceTitle: 'Upload replacement image',
        uploadReplaceDescription: 'PNG, JPG, WebP, or GIF. Max 10 MB.',
        keywordLabel: 'Keywords',
        addWeight: 'Add weighted tag',
        weightName: 'Tag name',
        tagWeight: 'Weight',
        weightError: 'Use unique, non-empty names and weights greater than 0.',
        keywordTooltip: 'Add keywords to improve retrieval recall.',
        keywordPlaceholder: 'Enter keywords and press Enter...',
        questionLabel: 'Matching questions',
        questionTooltip:
          'Add questions this chunk can answer to improve Q&A matching.',
        questionPlaceholder: 'Enter questions and press Enter...',
        cancel: 'Cancel',
        questionsUnchanged:
          'The text changed but the questions did not. Semantic search matches by the questions, so check that they still fit.',
        questionsCleared:
          'Questions cleared. Once you save, semantic search matches by the text.',
        showQuestions: 'Show questions',
        clearQuestions: 'Clear questions',
        restoreQuestions: 'Restore questions',
        close: 'Close editor',
        save: 'Save',
        saveNext: 'Save and next',
        previous: 'Previous chunk',
        next: 'Next chunk',
        discardDescription:
          'Your changes to chunk #{{no}} are not saved and cannot be recovered.',
        discardUnlisted: 'Your changes are not saved and cannot be recovered.',
        gone: 'This chunk no longer exists, perhaps because the document was parsed again. Your text cannot be saved, but you can copy it.',
        copyText: 'Copy text',
      },
      info: {
        title: 'Document information',
        collapsePanel: 'Collapse panel',
        expandPanel: 'Expand information panel',
        resizePreviewPanel: 'Resize preview panel',
        resizeInfoPanel: 'Resize information panel',
        selectedChunk: 'Selected chunk',
        editHint: 'Double-click a chunk or click edit to enter edit mode.',
        metadataTitle: 'Metadata',
        metadataDescription:
          'Metadata describes document properties and helps organize and manage documents.',
        startAnnotation: 'Start annotation',
        documentInfo: 'Document information',
        metadataInfo: 'Metadata',
        noMetadata: 'No metadata',
        fileInfo: 'File information',
        fileName: 'File name:',
        createTime: 'Created:',
        updateTime: 'Updated:',
        fileSize: 'File size:',
        source: 'Source:',
        technicalParams: 'Technical parameters',
        chunkMethod: 'Chunk method:',
        parserConfig: 'Detailed chunk configuration:',
        collapse: 'Collapse',
        expand: 'Expand',
        layoutRecognize: 'Layout recognition',
        chunkSize: 'Chunk size',
        delimiter: 'Delimiter',
        tagCount: 'Tag count',
        autoKeywords: 'Auto keywords',
        autoQuestions: 'Auto questions',
        htmlToExcel: 'Excel to HTML',
        enabled: 'Enabled',
        tocExtraction: 'TOC extraction',
        raptorEnhancement: 'RAPTOR enhancement',
        scope: 'Scope',
        singleFile: 'Single file',
        global: 'Global',
        maxToken: 'Max token',
        prompt: 'Prompt',
        graphRagEnhancement: 'GraphRAG enhancement',
        method: 'Method',
        light: 'Lightweight',
        standard: 'Standard',
        entityResolution: 'Entity resolution',
        communityReport: 'Community report',
        entityTypes: 'Entity types',
      },
      modal: {
        addTitle: 'Add new chunk',
        content: 'Chunk content',
        contentPlaceholder: 'Enter chunk content...',
        image: 'Image',
        imageUploaderTitle: 'Upload chunk image',
        imageUploaderDescription:
          'PNG, JPG, or WebP. Max 10 MB. The image is saved with the chunk.',
        selectImage: 'Select image',
        selectedImages: '{{count}} / {{maxFileCount}} images selected',
        clearImage: 'Clear image',
        totalSize: 'Total size:',
        remainingImages: '{{count}} more images can be added',
        removeImage: 'Remove image',
        tooManyImages: 'You can upload up to {{maxFileCount}} images.',
        keywords: 'Keywords',
        optional: '(Optional)',
        keywordPlaceholder: 'Enter keywords and press Enter...',
        questions: 'Matching questions',
        questionPlaceholder: 'Enter questions and press Enter...',
        cancel: 'Cancel',
        addChunk: 'Add chunk',
        deleteTitle: 'Delete chunk',
        deleteDescription:
          'Delete chunk "{{id}}"? This action cannot be undone.',
        bulkDeleteTitle: 'Delete selected chunks',
        bulkDeleteDescription:
          'Delete the selected {{count}} chunks? This action cannot be undone.',
        metadataTitle: 'Document metadata annotation',
        metadataDescription:
          'Add structured metadata for later retrieval and analysis.',
        fieldName: 'Field name',
        fieldNamePlaceholder: 'Field name...',
        fieldValue: 'Field value',
        fieldValuePlaceholder: 'Field value...',
        noMetadataFields: 'No metadata fields',
        removeMetadataField: 'Remove metadata field',
        addFirstFieldHint: 'Click the button below to add the first field.',
        addMetadataField: 'Add metadata field',
        saveMetadata: 'Save metadata',
        imagePreviewTitle: 'Image preview',
        imagePreviewAlt: 'Image preview',
        openInNewTab: 'Open in new tab',
        close: 'Close',
      },
    },
  },
}
