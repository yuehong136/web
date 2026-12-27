export default {
  datasource: {
    connectorFields: {
      apiToken: 'API Token',
      awsAccessKeyId: 'AWS Access Key ID',
      awsRegion: 'AWS Region',
      awsSecretAccessKey: 'AWS Secret Access Key',
      accessKey: 'Access Key',
      accessToken: 'Access Token',
      addressingStyle: 'Addressing Style',
      articles: 'Articles',
      baseId: 'Base ID',
      batchSize: 'Batch Size',
      bitbucketApiToken: 'Bitbucket API Token',
      bucketName: 'Bucket Name',
      channels: 'Channels',
      confluenceAccessToken: 'Confluence Access Token',
      confluenceUsername: 'Confluence Username',
      content: 'Content',
      discordBotToken: 'Discord Bot Token',
      endpointUrl: 'Endpoint URL',
      gcsAccessKeyId: 'GCS Access Key ID',
      gcsSecretAccessKey: 'GCS Secret Access Key',
      githubAccessToken: 'GitHub Access Token',
      gitlabPersonalToken: 'GitLab Personal Access Token',
      gitlabUrl: 'GitLab URL',
      iamRoleArn: 'IAM Role ARN',
      includeCodeFiles: 'Include Code Files',
      includeIssues: 'Include Issues',
      includeMergeRequests: 'Include Merge Requests',
      includePullRequests: 'Include Pull Requests',
      mailboxes: 'Mailboxes',
      moodleUrl: 'Moodle URL',
      myDriveEmails: 'My Drive Emails',
      notionToken: 'Notion Integration Token',
      ociAccessKeyId: 'OCI Access Key ID',
      ociNamespace: 'OCI Namespace',
      ociRegion: 'OCI Region',
      ociSecretAccessKey: 'OCI Secret Access Key',
      pageId: 'Page ID',
      pathStyle: 'Path style',
      pollRange: 'Poll Range',
      prefix: 'Prefix',
      primaryAdminEmail: 'Primary Admin Email',
      projectIds: 'Project IDs',
      projectName: 'Project Name',
      projectOwner: 'Project Owner',
      projects: 'Projects',
      r2AccessKeyId: 'R2 Access Key ID',
      r2AccountId: 'R2 Account ID',
      r2SecretAccessKey: 'R2 Secret Access Key',
      remotePath: 'Remote Path',
      repositoryName: 'Repository Name',
      repositoryOwner: 'Repository Owner',
      repositorySlugs: 'Repository Slugs',
      rootPageId: 'Root Page ID',
      serverIds: 'Server IDs',
      sharedFolderUrls: 'Shared Folder URLs',
      spaceKey: 'Space Key',
      tableNameOrId: 'Table Name or ID',
      teamId: 'Team ID',
      tickets: 'Tickets',
      virtualHostedStyle: 'Virtual-hosted style',
      webdavServerUrl: 'WebDAV Server URL',
      wikiBaseUrl: 'Wiki Base URL',
      workspace: 'Workspace',
      workspaceId: 'Workspace ID',
      zendeskDomain: 'Zendesk Domain',
      zendeskEmail: 'Zendesk Email',
      zendeskToken: 'Zendesk Token',
    },
    google: {
      label: 'Google credentials',
      upload: 'Choose JSON file',
      paste: 'Paste JSON',
      hint: 'Choose one Google OAuth web client or authorized token file (up to 64 KB).',
      invalid:
        'Choose a Google OAuth web client, or tokens with a client ID, client secret and refresh token.',
      single: 'Choose one JSON file up to 64 KB.',
      blocked: 'Allow pop-ups for this page and try again.',
      saved: 'Credentials provided',
      replace: 'Replace credentials',
      reading: 'Reading file…',
    },
    box: {
      blocked: 'Allow pop-ups for this page and try again.',
      clientId: 'Box client ID',
      secret: 'Box client secret',
      manual: 'Paste token JSON',
      change: 'Change account',
      saved:
        'The saved account stays connected unless you authorize another account.',
      folder: 'Folder ID',
      invalid:
        'Enter valid Box token JSON or authorize your account in a browser.',
    },
    bigQuery: {
      description:
        'Sync rows from a BigQuery table or GoogleSQL query. Query charges may apply.',
      project: 'Billing project ID',
      key: 'Service account JSON',
      paste: 'Paste the complete service account key',
      keyError:
        'Enter valid service account JSON with a client email, private key and Google token endpoint.',
      saved: 'Leave blank to keep the saved key',
      mode: 'Read from',
      table: 'Table',
      dataset: 'Dataset ID',
      tableId: 'Table ID',
      contentTip:
        'Separate columns with commas. The text from these columns becomes the document content.',
      columnsError: 'Enter one or more column names separated by commas.',
      location: 'Job location',
      maximum_bytes_billed: 'Billing limit per query (bytes)',
      budgetTip:
        'BigQuery rejects queries that exceed this limit. The default is 1 GiB.',
      advanced: 'Configure metadata, incremental sync and job options',
      idTip:
        'Use a stable unique column for document IDs. Leave blank to use a content hash.',
      timeTip: 'Use a date, timestamp or numeric column to sync newer rows.',
      job_timeout_ms: 'Job timeout (ms)',
      page_size: 'Rows per result page',
      batch_size: 'Documents per sync batch',
      positive: 'Enter a positive whole number.',
      advancedError:
        'Open job options and enter positive whole numbers for the timeout, page size and batch size.',
      cache: 'Reuse cached query results',
      testFailed:
        'Check the saved credentials, table or query, column names and billing limit.',
    },
    mssqlDescription:
      'Connect to Microsoft SQL Server using a SELECT-only account.',
    mssqlQueryTip:
      'Enter one SELECT query. Markdown SQL fences and schema-qualified names are supported. WHERE, TOP, ORDER BY and paging keep their original scope.',
    mssqlContentColumnsTip:
      'Columns whose text is used as document content. Leave empty to use all columns.',
    mssqlMetadataColumnsTip: 'Columns to attach as document metadata.',
    mssqlIdColumnTip: 'Stable unique column used as the document ID.',
    mssqlTimestampColumnTip:
      'Date/time column for incremental sync. SQL Server timestamp/rowversion columns are not date/time values.',
    invalidDatabasePort: 'Enter a whole port number from 1 to 65535.',

    salesforce: {
      name: 'Salesforce',
      description:
        'Sync CRM records from a Salesforce org through SOQL. Saving validates configuration without connecting to Salesforce.',
      instance_url: 'Organization URL',
      instance_urlTip:
        'Canonical HTTPS Salesforce org origin, without a trailing slash, credentials, port, path, query or fragment.',
      client_id: 'Client ID',
      client_idTip:
        'Consumer Key of a Connected App with Client Credentials Flow enabled and the api scope.',
      client_secret: 'Client secret',
      client_secretTip:
        'Consumer Secret of the Connected App used for client credentials authentication.',
      objectScope: 'Object scope',
      objectScopeTip:
        'Default objects: Account, Contact, Opportunity, Case and Knowledge__kav. Knowledge is optional only for the default scope. No objects syncs nothing.',
      defaultScope: 'Default objects',
      noneScope: 'No objects',
      selectedScope: 'Selected objects',
      objects: 'Object API names',
      objectsTip:
        'Comma-separated SObject API names. Every explicitly selected object must be available in the org.',
      apiVersion: 'API version',
      apiVersionTip:
        'Use a REST API version supported by your org. Leave blank to use v59.0.',
      batchSize: 'Document batch size',
      batchSizeTip: 'A whole number from 1 to 1000. Leave blank to use 100.',
      instanceUrlInvalid:
        'Enter a canonical HTTPS Salesforce organization origin, such as https://your-domain.my.salesforce.com.',
      objectsInvalid:
        'Enter comma-separated SObject API names using letters, digits and underscores; each name must start with a letter.',
      apiVersionInvalid: 'Enter an API version such as v59.0.',
      batchSizeInvalid: 'Enter a whole number from 1 to 1000.',
    },
    azureBlob: {
      name: 'Azure Blob Storage',
      description: 'Sync an Azure Blob container with ETag change detection.',
      authMode: 'Authentication',
      authModeTip:
        'Choose one credential method. Saving checks configuration without connecting to Azure.',
      account_keyMode: 'Account key',
      connection_stringMode: 'Connection string',
      sas_tokenMode: 'SAS token',
      account_name: 'Storage account name',
      account_nameTip:
        'The Azure storage account for account key authentication.',
      account_key: 'Account key',
      account_keyTip:
        'Storage account access key. Only sent for account key authentication.',
      connection_string: 'Connection string',
      connection_stringTip:
        'An HTTPS Azure Storage connection string for the selected account.',
      container_name: 'Container name',
      container_nameTip:
        'The container to sync for account key or connection string authentication.',
      container_url: 'Container URL',
      container_urlTip:
        'HTTPS Azure public, China or Government Blob container URL. Enter the SAS token separately. Custom endpoints are unsupported.',
      sas_token: 'SAS token',
      sas_tokenTip:
        'The SAS query string for this container, with or without the leading question mark.',
      prefix: 'Blob name prefix (optional)',
      prefixTip:
        'Exact, case-sensitive prefix. Use docs/ for a folder; docs also matches docs2. Leave blank for the entire container.',
      batchSize: 'Document batch size',
      batchSizeTip: 'A whole number from 1 to 1000. Leave blank to use 2.',
      allowImages: 'Include image files',
      batchSizeInvalid: 'Enter a whole number from 1 to 1000.',
      containerUrlInvalid:
        'Enter an HTTPS Azure Blob container URL without credentials, port, query or fragment.',
      authModeInvalid: 'Choose an authentication method.',
      invalidConfig:
        'Check the Azure Blob configuration and active credentials.',
    },
    microsoft: {
      outlookTestFailed:
        'Connection test failed. Check the saved mailbox list, folder and Mail.Read application permission.',
      outlookDescription:
        'Sync mail from explicitly selected Outlook mailboxes through Microsoft Graph.',
      outlookPermissions:
        'Requires Mail.Read application permission with administrator consent. Reads mail bodies, not attachment files.',
      userIds: 'Mailbox user IDs',
      userIdsPlaceholder: 'Enter a user ID or email, then press Enter',
      userIdsTip:
        'Only these mailboxes are synced. An empty list syncs nothing and cannot pass a connection test. No tenant-wide discovery.',
      userIdsInvalid:
        'Enter unique, nonempty mailbox IDs or emails without surrounding spaces.',
      mailFolder: 'Mail folder',
      mailFolderTip:
        'One folder ID or well-known name, such as inbox. Applies to every selected mailbox.',
      mailFolderInvalid: 'Enter a folder ID or well-known name.',

      teamsDescription:
        'Sync Microsoft Teams channel posts and replies through Microsoft Graph.',
      onedriveDescription:
        'Sync files from explicitly selected OneDrive drives through Microsoft Graph.',
      tenant_id: 'Tenant ID',
      client_id: 'Client ID',
      client_secret: 'Client secret',
      teamsPermissions:
        'Requires Team.ReadBasic.All and ChannelMessage.Read.All application permissions with administrator consent.',
      onedrivePermissions:
        'Requires Files.Read.All application permission with administrator consent.',
      driveIds: 'Drive IDs',
      driveIdsPlaceholder: 'Enter a drive ID, then press Enter',
      driveIdsTip:
        'Only these drives are synced. An empty list syncs no drives. Obtain drive IDs from a user, group or site in Microsoft Graph.',
      driveIdsInvalid: 'Enter unique, non-empty drive IDs.',
      folderPath: 'Folder path (optional)',
      folderPathTip:
        'Limit sync to a subfolder in each selected drive. Leave blank to sync the full selected drives.',
      folderPathInvalid:
        'Enter a folder path without parent directory segments (..).',
      batchSize: 'Document batch size',
      batchSizeInvalid: 'Enter a positive whole number.',
    },

    sharepoint: {
      description:
        'Sync SharePoint document libraries through Microsoft Graph.',
      siteUrl: 'Site URL',
      siteUrlTip:
        'Full site URL, for example https://contoso.sharepoint.com/sites/MySite. Requires Sites.Read.All and Files.Read.All application permissions with admin consent.',
      tenantId: 'Tenant ID',
      clientId: 'Client ID',
      clientSecret: 'Client secret',
    },
    slack: {
      description: 'Sync Slack channel messages and threads.',
      botToken: 'Bot token',
      botTokenTip:
        'Slack token with access to the selected channels. Requires channels:read, channels:history, users:read and groups:read/groups:history for private channels. Thread replies require a token permitted to read replies for that channel type.',
      channelScope: 'Channel scope',
      allChannels: 'All accessible channels',
      selectedChannels: 'Selected channels',
      noChannels: 'No channels',
      channels: 'Channels',
      channelsPlaceholder: 'Channel name, then Enter',
      channelsTip:
        'Exact channel names, optionally prefixed with #. Select All accessible channels to sync all; an empty selection syncs none.',
      useRegex: 'Match channel names with regular expressions',
    },
    stop: 'Stop',
    refreshMinutes: 'Sync interval (minutes)',
    pruneMinutes: 'Check for source deletions every (minutes; 0 for never)',
    timeoutSeconds: 'Longest time for one sync (seconds)',
    scheduleInteger: 'Enter a whole number of at least {{minimum}}.',
    logTask: 'Task',
    logStartedAt: 'Started at',
    taskSync: 'Sync',
    taskPrune: 'Prune',
    pruneInProgress: 'Removing documents deleted at the source',
    pruneCompleted: 'Removed {{removed}} documents · {{errors}} errors',
    readyToRun: 'Starting soon',

    restApi: {
      nextCursorField: 'Next cursor field',
      nextCursorFieldTip:
        'Top-level field used when Next cursor JSONPath is empty.',
      hasNextPagePath: 'Has next page JSONPath',
      hasNextPagePathTip:
        'Optional JSONPath resolving to a boolean. True continues pagination even after an empty page.',
      batchSize: 'Document batch size',
      fieldTypeHints: 'Field type hints (JSON)',
      fieldTypeHintsTip: 'Map field paths to string, number or date.',
      fieldDefaults: 'Field default values (JSON)',
      contentTemplate: 'Content template',
      contentTemplateTip:
        'Optional {field} template. Replace dots in nested field names with underscores.',
      name: 'REST API',
      description:
        'Sync documents from an HTTP API with configurable authentication, field mapping and pagination.',
      url: 'Base URL',
      method: 'HTTP method',
      queryParams: 'Query parameters',
      queryParamsTip:
        'JSON object or one key=value pair per line. URL query parameters are also supported.',
      itemsPath: 'Items JSONPath',
      itemsPathTip:
        'JSONPath to the items array, for example $.data.items. Leave blank to detect a top-level array.',
      idField: 'ID field',
      idFieldTip:
        'Field path for a stable item ID. Leave blank to use a content hash.',
      authType: 'Authentication',
      none: 'None',
      api_key_header: 'API key header',
      bearer: 'Bearer token',
      basic: 'Username and password',
      headerName: 'API key header name',
      apiKey: 'API key',
      bearerToken: 'Bearer token',
      username: 'Username',
      password: 'Password',
      contentFields: 'Content fields',
      contentFieldsTip:
        'Comma-separated field paths to combine as document content, for example title,body or comments[*].text.',
      contentFieldsRequired: 'Enter at least one content field.',
      metadataFields: 'Metadata fields',
      metadataFieldsTip:
        'Comma-separated field paths to store as document metadata.',
      paginationType: 'Pagination',
      page: 'Page number',
      offset: 'Offset',
      cursor: 'Cursor',
      startPage: 'Start page',
      offsetParam: 'Offset parameter',
      startOffset: 'Start offset',
      cursorParam: 'Cursor parameter',
      nextCursorPath: 'Next cursor JSONPath',
      nextCursorPathTip:
        'JSONPath to the next cursor, for example $.pagination.next_cursor.',
      settings: 'Settings',
      standard: 'Standard',
      advanced: 'Advanced',
      headers: 'Custom headers',
      headersTip: 'JSON object or one key=value pair per line.',
      pageParam: 'Page parameter',
      pageSizeParam: 'Page size parameter',
      pageSize: 'Page size',
      limitParam: 'Limit parameter',
      limit: 'Offset page limit',
      initialCursor: 'Initial cursor',
      maxPages: 'Maximum pages',
      requestDelay: 'Request delay (seconds)',
      pollTimestampField: 'Poll timestamp field',
      pollTimestampFieldTip:
        'Item timestamp field for incremental sync. Leave blank to fetch all items on each sync.',
      requestBody: 'Request body (JSON)',
      requestBodyTip:
        'JSON object sent with POST requests. Leave blank to send an empty object.',
      objectRequired: 'Enter a valid JSON object.',
      keyValueRequired: 'Enter a JSON object or one key=value pair per line.',
      urlRequired: 'Enter a valid HTTP or HTTPS URL.',
      integerRequired:
        'Enter a non-negative whole number. Sizes and limits must be positive; maximum pages and batch size cannot exceed 10,000.',
      delayRequired: 'Enter a request delay between 0 and 60 seconds.',
      invalidConfig:
        'Check the REST API configuration. JSON fields must contain objects.',
      testConnection: 'Test connection',
      testing: 'Testing connection…',
      testSavedConfig:
        'Tests the saved configuration. Save your changes before testing.',
      testSuccess: 'Connection successful.',
      testFailed:
        'Connection test failed. Check the saved URL, authentication and response mapping.',
    },
    dingtalkName: 'DingTalk AI Table',
    dingtalkDescription: 'Sync records from every sheet in a DingTalk table.',
    dingtalkTableId: 'Table ID',
    dingtalkOperatorId: 'Operator Union ID',
    dingtalkAccessToken: 'Access token',
    // Page titles
    title: 'Data Source Management',
    description:
      'Manage and configure external data sources, supporting various cloud storage, collaboration platforms, and code repositories.',

    // Data source list
    addedSources: 'Added Data Sources',
    availableSources: 'Available Data Sources',
    availableSourcesDescription: 'Pick a type to add a new source',
    emptyTip: 'What you add syncs into the knowledge bases you link it to',
    emptyStart: {
      title: 'Connect your first data source',
      connect: 'Connect',
    },
    connectedCount_one: '{{count}} connection',
    connectedCount_other: '{{count}} connections',
    settingsNamed: 'Settings for {{name}}',
    groups: {
      storage: 'Cloud storage',
      collaboration: 'Collaboration',
      codeRepository: 'Code repositories',
      database: 'Databases',
      communication: 'Mail, messaging and more',
    },

    // Add modal
    addModalTitle: 'Add {{name}} Data Source',

    // Delete confirmation
    deleteConfirmTitle: 'Delete Data Source',
    deleteNamed: 'Delete {{name}}',
    addNamed: 'Add {{name}}',
    deleteConfirmMessage:
      'Are you sure you want to delete data source "{{name}}"? This action cannot be undone and linked knowledge bases will no longer sync data.',

    // Detail page
    configuration: 'Settings',
    syncLogs: 'Sync Logs',
    syncHistory: 'Sync history',
    notFound: 'This data source can’t be found',
    notFoundDescription:
      'It may have been deleted, or you may not have access to it.',
    backToList: 'Back to data sources',
    loadingDetail: 'Loading data source',

    // Status
    statusPending: 'Waiting',
    statusRunning: 'Running',
    statusScheduled: 'Scheduled',
    statusCompleted: 'Completed',
    statusFailed: 'Failed',

    // Actions
    pause: 'Pause',
    resume: 'Resume',
    rebuild: 'Rebuild',
    autoParse: 'Auto Parse',
    unbind: 'Unbind',

    // Log table
    logKnowledgeBase: 'Knowledge Base',
    logStatus: 'Status',
    logDocsIndexed: 'Total documents synced',
    logErrors: 'Errors',
    logTime: 'Time',
    logSummary: 'Result',
    logCursor: 'Changes up to',
    logSummaryScheduled: 'Waiting for the next automatic sync',
    logSummaryRunning: 'Reading the source',
    logSummaryPaused: 'Stopped before anything was synced',

    statusCancelled: 'Cancelled',
    logFinishedAt: 'Finished at',
    loadingList: 'Loading data sources',
    failedCount_one: '{{count}} failed to sync',
    failedCount_other: '{{count}} failed to sync',
    loadListFailed: 'Your data sources couldn’t be loaded',
    loadDetailFailed: 'This data source couldn’t be loaded',
    loadFailedDescription: 'Check your connection and try again.',
    noAccess: 'You don’t have access to data sources',
    noAccessDescription: 'Ask your administrator for access.',
    historyError: 'The sync history couldn’t be loaded.',

    // Settings groups
    sections: {
      connection: {
        title: 'Connection',
        description: 'Where the source is and who signs in.',
      },
      scope: {
        title: 'What to sync',
        description: 'Which content is read, and how.',
      },
      schedule: {
        title: 'Schedule',
        description: 'How often it syncs, and whether deletions follow.',
      },
    },

    // Sync state and actions
    sync: {
      label: 'Sync status',
      now: 'Sync now',
      retry: 'Try again',
      restart: 'Start over',
      restartTitle: 'Start the sync over?',
      restartDescription:
        'The sync in progress is cancelled and queued again. Documents that are already synced stay.',
      started: 'The sync is about to start',
      stopped: 'Automatic syncing stopped',
      phase: {
        notStarted: 'Not syncing yet',
        unlinked: 'Not linked to a knowledge base',
        first: 'Waiting for the first sync',
        running: 'Syncing now',
        pruning: 'Removing documents deleted at the source',
        queued: 'About to sync',
        waiting: 'Syncing automatically',
        paused: 'Automatic syncing is stopped',
        failed: 'Sync failed, so automatic syncing stopped',
      },
      status: {
        pending: 'Not syncing yet',
        running: 'Syncing now',
        scheduled: 'Automatic syncing on',
        paused: 'Stopped',
        completed: 'Completed',
        failed: 'Last sync failed',
      },
      unlinkedHint:
        'Link it in the settings of a knowledge base and syncing starts by itself.',
      notStartedHint: 'Check the settings below and save to start syncing.',
      openKnowledge: 'Open knowledge bases',
      startedAt: 'Started',
      lastSync: 'Last synced',
      lastFailed: 'Failed',
      lastSuccess: 'Last success',
      next: 'Next sync {{time}}',
      startsIn: 'Starts {{time}}',
      into: 'Syncs into',
      moreKnowledgeBases_one: 'and {{count}} more',
      moreKnowledgeBases_other: 'and {{count}} more',
      documents_one: '{{count}} new or changed document',
      documents_other: '{{count}} new or changed documents',
      documentsSoFar_one: '{{count}} document so far',
      documentsSoFar_other: '{{count}} documents so far',
      documentErrors_one: '{{count}} failed',
      documentErrors_other: '{{count}} failed',
      stoppedAfter_one: 'Stopped after {{count}} document',
      stoppedAfter_other: 'Stopped after {{count}} documents',
      noChanges: 'Nothing new',
      heldReason:
        'You have unsaved changes. Save or discard them to control syncing.',
      technicalDetails: 'Technical details',
      details: 'Details',
      detailsFor: 'Sync details for {{name}}',
      fixConnection: 'Check the connection',
      fixScope: 'Check what to sync',
      fixSchedule: 'Adjust the schedule',
      unsaved: 'Unsaved changes',
      notStartedSave: 'Confirm the settings',
      saveNote: {
        first: 'Saving starts the sync.',
        unlinked:
          'The sync uses these settings once a knowledge base is linked.',
        running: 'Saving restarts the sync with the new settings.',
        paused: 'Saving turns automatic syncing back on.',
        other: 'Saving starts a sync right away.',
      },
      discard: 'Discard',
      discardTitle: 'Discard unsaved changes?',
      discardDescription: 'The settings you changed won’t be saved.',
      keepEditing: 'Keep editing',
      leaveTitle: 'Leave this page?',
      leave: 'Leave',
    },

    // Why a sync failed and what to do
    syncError: {
      documents: {
        reason_one: '{{count}} document couldn’t be synced',
        reason_other: '{{count}} documents couldn’t be synced',
        next: 'Trying again goes through these documents once more.',
      },
      timeout: {
        reason: 'The sync took too long and was stopped',
        next: 'Trying again continues where it stopped. With a lot of content, allow more time for one sync.',
      },
      rateLimit: {
        reason: 'The source limits how often it can be read',
        next: 'Wait a while and try again. If this keeps happening, sync less often.',
      },
      credentials: {
        reason: 'The credentials are missing, invalid or expired',
        next: 'Update them under Connection. Saving starts the sync again.',
      },
      permission: {
        reason: 'The account isn’t allowed to read this content',
        next: 'Give it access at the source and try again, or use another account under Connection.',
      },
      notFound: {
        reason:
          'The content couldn’t be found. It may have been moved, renamed or deleted',
        next: 'Check the names and paths under What to sync. Saving starts the sync again.',
      },
      network: {
        reason: 'The source couldn’t be reached',
        next: 'Make sure the address is right and the service is up, then try again.',
      },
      deletion: {
        reason: 'Checking for deleted documents failed',
        next: 'Try again. If it keeps failing, turn off Sync source deletions for now.',
      },
      unknown: {
        reason: 'Something went wrong during the sync',
        next: 'Try again. If it keeps failing, contact your administrator.',
      },
    },

    // The last sync, from a card in the list
    lastSync: {
      label: 'Last sync',
      why: 'See why',
      labelNamed: 'Last sync of {{name}}',
      whyNamed: 'See why {{name}} failed to sync',
      none: 'No sync has finished yet.',
      open: 'Open history and settings',
    },

    catalog: {
      search: 'Search source types',
      found_one: '{{count}} source type found',
      found_other: '{{count}} source types found',
      inUse_one: '{{count}} added',
      inUse_other: '{{count}} added',
      noMatch: 'Nothing found for “{{query}}”',
      noMatchHint:
        'If it offers an HTTP API, you can connect it with REST API.',
      clear: 'Clear search',
    },

    // Link data source
    dataSources: 'Data Sources',
    manageLinkedSources:
      'Files from these sources are synced automatically. Changes here apply at once, without saving.',
    linkDataSource: 'Link Data Source',
    linkDataSourceDescription:
      'Select a data source to link to this knowledge base. Files will sync automatically.',
    confirmLink: 'Confirm Link',
    noAvailableSources: 'No available data sources',
    configureSourcesFirst: 'Please configure data sources in settings first',
    linkSourcesTip:
      'Link a data source to sync its files into this knowledge base automatically.',

    // OAuth authentication
    pasteOAuthTokenPlaceholder:
      'Paste OAuth Token JSON, or click button below to authorize',
    pasteBoxTokenPlaceholder:
      '{ "client_id": "...", "client_secret": "...", "redirect_uri": "..." }',
    waitingForAuth: 'Waiting for authorization...',
    authenticateWithGoogle: 'Authenticate with Google',
    authenticateWithGmail: 'Authenticate with Gmail',
    authenticateWithBox: 'Authenticate with Box',
    authSuccess: 'Authorization successful',
    oauthError: 'Authorization failed, please try again',
    oauthTimeout: 'Authorization timed out, please try again',
    boxCredentialsRequired: 'Please fill in Client ID and Client Secret first',

    // Authentication method
    authMethod: 'Authentication Method',

    // Index mode
    indexMode: 'Index Mode',
    indexEverything: 'Index Everything',
    indexSpaceOnly: 'Space Only',
    indexPageOnly: 'Page Only',
    indexWorkspace: 'Index Workspace',
    indexRepositories: 'Index Specific Repositories',
    indexProjects: 'Index Specific Projects',

    // S3 related
    s3Description:
      'Connect to Amazon S3 bucket and sync files to knowledge base',
    s3RegionTip: 'AWS region, e.g. us-east-1, ap-northeast-1',
    s3PrefixTip: 'Only sync files with specified prefix',
    s3Compatible: 'S3 Compatible Storage',
    otherS3Compatible: 'Other S3 Compatible Storage',
    s3EndpointTip: 'Endpoint URL for S3 compatible storage',

    // R2 related
    r2Description:
      'Connect to Cloudflare R2 bucket and sync files to knowledge base',

    // Google Cloud Storage related
    googleCloudStorageDescription: 'Connect to Google Cloud Storage bucket',

    // Oracle Cloud Storage related
    ociStorageDescription:
      'Connect to Oracle Cloud Infrastructure Object Storage',

    // Dropbox related
    dropboxDescription:
      'Connect to Dropbox cloud storage and sync files and folders',
    dropboxAccessTokenTip: 'Get access token from Dropbox developer console',
    boxOAuthConfiguration: 'Box OAuth Configuration',

    // Box related
    boxDescription: 'Connect to Box cloud storage and sync enterprise files',

    // WebDAV related
    webdavDescription:
      'Connect to WebDAV server, supports NextCloud, ownCloud, etc.',
    webdavRemotePathTip: 'Remote directory path to sync',

    // Notion related
    notionDescription:
      'Connect to Notion workspace and sync pages and databases',

    // Confluence related
    confluenceDescription:
      'Connect to Confluence knowledge base and sync documents and spaces',
    confluenceWikiBaseTip: 'Wiki base URL of your Confluence instance',
    confluenceIsCloud: 'Cloud Version',
    confluenceSpaceTip: 'Space key to index',
    confluencePageIdTip: 'Starting page ID to index',
    confluenceTokenTip: 'Get API Token from Atlassian account settings',

    seafileDescription:
      'Sync files from SeaFile accounts, libraries or directories',
    seafileUrl: 'Server URL',
    seafileScope: 'Sync scope',
    seafileScope_account: 'Account',
    seafileScope_library: 'Library',
    seafileScope_directory: 'Directory',
    seafileRepo: 'Library ID',
    seafilePath: 'Directory path',
    seafileShared: 'Include shared libraries',
    seafileToken: 'Account token',
    seafileRepoToken: 'Library token',
    seafileScopeTip:
      'Library and directory scopes require a library ID. Directory scope also requires a non-root path.',
    seafileCredentialsTip:
      'Supply an account token, or a library token for library/directory scope.',
    zendeskDeletionLimit:
      'Source deletion sync is available for articles only. Ticket exports omit the most recent minute, so ticket deletion sync stays off.',
    syncDeletedFiles: 'Sync source deletions',
    syncDeletedFilesTip:
      'Off by default. Applies to subsequent syncs; initial imports and rebuilds do not check deletions. A successful complete source listing removes knowledge base documents missing from that listing. A complete empty listing removes all linked documents. The listing follows your current credentials and configuration; narrowing permissions, paths or JQL may also remove local documents. Permission or pagination failures never delete based on partial results.',
    notionSyncDeletedFilesTip:
      'Off by default. Notion deletion sync requires Root Page Id and a complete recursive listing of that root; workspace Search does not support deletion sync. Missing documents are removed from the knowledge base, and a complete empty listing removes all linked documents. The listing follows your current credentials and configuration; narrowing permissions or root scope may also remove local documents. Permission or pagination failures never delete based on partial results.',
    jiraBaseUrl: 'Jira Base URL',
    jiraProjectKey: 'Project Key',
    jiraJql: 'Custom JQL',
    jiraBatchSize: 'Batch Size',
    jiraAttachmentSize: 'Attachment Size Limit (bytes)',
    jiraAttachmentSizeTip: 'Maximum size of each attachment to sync.',
    jiraLabelsToSkip: 'Labels to Skip',
    jiraCommentBlacklist: 'Comment Email Blacklist',
    jiraIncludeComments: 'Include Comments',
    jiraIncludeAttachments: 'Include Attachments',
    jiraMode: 'Authentication Mode',
    jiraTokenAuthentication: 'API token',
    jiraPasswordAuthentication: 'Username and password',
    jiraEmail: 'Jira User Email',
    jiraToken: 'Jira API Token',
    jiraUsername: 'Jira Username',
    jiraPassword: 'Jira Password',
    jiraPasswordTip: 'Username and password authentication for Jira Server.',
    jiraScopedToken: 'Use Scoped Token',
    jiraServerCredentialsRequired: 'Enter a Jira username and password.',
    jiraCloudCredentialsRequired: 'Enter a Jira API token.',

    // Jira related
    jiraDescription: 'Connect to Jira project and sync issues and comments',
    jiraBaseUrlTip: 'Base URL of your Jira instance',
    jiraProjectKeyTip: 'Project key to index',
    jiraJqlTip: 'Custom JQL query to filter issues',
    jiraBatchSizeTip: 'Number of issues to fetch per batch',
    jiraCommentsTip: 'Whether to index issue comments',
    jiraAttachmentsTip: 'Whether to index issue attachments',
    jiraEmailTip: 'Email address for API authentication',
    jiraTokenTip: 'Get API Token from Atlassian account settings',

    // Asana related
    asanaDescription: 'Connect to Asana project and sync tasks and comments',

    // Airtable related
    airtableDescription: 'Connect to Airtable database and sync table data',

    // Zendesk related
    zendeskDescription:
      'Connect to Zendesk knowledge base and sync articles and tickets',

    // GitHub related
    githubDescription:
      'Connect to GitHub repository and sync code, issues, and PRs',

    // GitLab related
    gitlabDescription:
      'Connect to GitLab project and sync code, issues, and MRs',

    // Bitbucket related
    bitbucketDescription:
      'Connect to Bitbucket repository and sync code and PRs',
    bitbucketWorkspaceTip: 'Bitbucket workspace ID',
    bitbucketRepoSlugsTip: 'Repository slugs to index, separated by commas',
    bitbucketProjectsTip: 'Project keys to index, separated by commas',
    bitbucketAccountEmail: 'Bitbucket account email',
    bitbucketAccountEmailTip:
      'Email of the Atlassian account associated with the API token',
    bitbucketTokenTip: 'API token for the specified Bitbucket account',

    // Database related
    fieldHost: 'Host',
    fieldPort: 'Port',
    fieldDatabase: 'Database',
    fieldUsername: 'Username',
    fieldPassword: 'Password',
    fieldSqlQuery: 'SQL Query',
    fieldContentColumns: 'Content Columns',
    fieldMetadataColumns: 'Metadata Columns',
    fieldIdColumn: 'ID Column',
    fieldTimestampColumn: 'Timestamp Column',
    rdbmsQueryPlaceholder: 'Leave empty to load all tables',
    mysqlDescription:
      'Connect to MySQL database to sync table rows using SQL queries',
    mysqlQueryTip:
      'SQL query to extract data from your database, for example SELECT * FROM products WHERE status = "active".',
    mysqlContentColumnsTip:
      'Comma-separated column names whose values will be combined as document content for vectorization.',
    mysqlMetadataColumnsTip:
      'Comma-separated column names to store as document metadata without vectorizing them.',
    mysqlIdColumnTip:
      'Column to use as the unique document ID. If omitted, a content hash is used.',
    mysqlTimestampColumnTip:
      'Datetime or timestamp column for incremental sync. Only rows modified after the last sync are fetched.',
    postgresqlDescription:
      'Connect to PostgreSQL database to sync table rows using SQL queries',
    postgresqlQueryTip:
      "SQL query to extract data from your database, for example SELECT * FROM products WHERE status = 'active'.",
    postgresqlContentColumnsTip:
      'Comma-separated column names whose values will be combined as document content for vectorization.',
    postgresqlMetadataColumnsTip:
      'Comma-separated column names to store as document metadata without vectorizing them.',
    postgresqlIdColumnTip:
      'Column to use as the unique document ID. If omitted, a content hash is used.',
    postgresqlTimestampColumnTip:
      'Datetime or timestamp column for incremental sync. Only rows modified after the last sync are fetched.',

    // Google Drive related
    googleDriveDescription:
      'Connect to Google Drive and sync documents and files',
    google_drivePrimaryAdminTip: 'Google account email with admin permissions',
    google_driveTokenTip:
      'Authorize a web client with Google, or provide an existing token file.',
    google_driveMyDriveEmailsTip:
      'Service accounts only: comma-separated user emails. Leave blank for OAuth connections.',
    google_driveSharedFoldersTip:
      'Shared folder URLs to index, separated by commas',

    // Gmail related
    gmailDescription: 'Connect to Gmail mailbox and sync email content',
    gmailPrimaryAdminTip: 'Gmail account email with admin permissions',
    gmailTokenTip:
      'Authorize a web client with Google, or provide an existing token file.',

    // Discord related
    discordDescription:
      'Connect to Discord server and sync messages and attachments',

    // Moodle related
    moodleDescription:
      'Connect to Moodle learning platform and sync courses and resources',

    // RSS related
    rssDescription: 'Connect to an RSS or Atom feed and sync articles',
    rssFeedUrl: 'Feed URL',
    rssBatchSize: 'Batch size',
    rssSyncDeletedFilesTip:
      'Mirror the current feed. Articles that leave its rolling window are also deleted locally, even if the original article still exists. Leave off to retain history.',

    // IMAP related
    imapDescription:
      'Connect to mailbox via IMAP protocol and sync email content',
  },
}
