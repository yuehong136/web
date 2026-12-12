export const appearanceResource = {
  appearance: {
    title: 'Appearance',
    description: 'Choose how the workspace looks and feels.',
    reset: 'Restore defaults',
    saved: 'Saved on this device',
    preset: 'Workspace style',
    typeSample: 'Aa',
    presetDescription: '{{name}} · {{description}}',
    presets: {
      ink: {
        name: 'Ink',
        description: 'Neutral gray and indigo. Default.',
      },
      mist: { name: 'Mist', description: 'Cool gray with steel blue accents.' },
      celadon: {
        name: 'Celadon',
        description: 'Green-gray with teal accents.',
      },
      clay: { name: 'Clay', description: 'Warm paper and serif answers.' },
      iris: { name: 'Iris', description: 'Violet accents against soft gray.' },
      amber: { name: 'Amber', description: 'Graphite with amber highlights.' },
      pine: {
        name: 'Pine Ink',
        description: 'Pine green citations on a soft green tint.',
      },
      paperBlue: {
        name: 'Paper Blue',
        description: 'Blue accents on warm paper.',
      },
      custom: {
        name: 'Custom',
        description: 'Use your brand color.',
      },
    },
    mode: 'Color mode',
    modes: { system: 'Follow system', light: 'Light', dark: 'Dark' },
    density: 'Information density',
    densities: { comfortable: 'Comfortable', compact: 'Compact' },
    textScale: 'Reading size',
    scales: { standard: 'Standard', larger: 'Larger', largest: 'Largest' },
    motion: 'Motion',
    motionDescription:
      'Follow system respects your device settings. Full motion always plays the thinking shimmer and glyph animations.',
    motions: {
      system: 'Follow system',
      reduced: 'Reduce motion',
      full: 'Full motion',
    },
    contrast: 'Contrast',
    contrastDescription:
      'High contrast makes secondary text, borders and focus rings easier to see.',
    contrasts: { standard: 'Standard', high: 'High' },
    action: 'Primary button color',
    actionDescription: 'Use ink or the accent for primary and send buttons.',
    actions: { scheme: 'Follow style', ink: 'Ink', accent: 'Accent' },
    brand: {
      title: 'Custom palette',
      description: 'Saved on this device only.',
      color: 'Brand color',
      colorDescription:
        'Sets the accent hue and vividness. Lightness adjusts for contrast.',
      chroma: 'Vividness',
      neutral: 'Neutral tint',
      neutralDescription: 'Lets the grays carry a little of the brand color.',
    },
    language: 'Interface language',
    languageDescription:
      'Applies to the interface. Your messages and model responses keep their own language.',
    preview: 'Live preview',
    previewDescription: 'Sample conversation',
    previewQuestion: 'Is the new search ready to launch?',
    previewTrace: 'Checked the evaluation report',
    previewAnswer: 'Hold off on the full rollout.',
    previewDetail:
      'Recall met the target at 92%, but the 95th percentile response time was 2.4 seconds, above the 2-second limit.',
    previewSource: 'Search evaluation',
    previewDocument: 'Evaluation report · Page 6',
    previewSourceDetail:
      'Recall was 92% (target ≥ 90%). P95 response time was 2.4 s (target ≤ 2 s).',
    previewFollowUp: 'How much faster does it need to be?',
    previewCalculation:
      'Cut P95 response time by at least 0.4 seconds, or about 16.7% of the current 2.4 seconds.',
  },
}
