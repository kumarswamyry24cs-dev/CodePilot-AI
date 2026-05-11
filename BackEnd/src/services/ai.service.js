const { GoogleGenerativeAI } = require('@google/generative-ai');

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GEMINI_KEY || 'missing-key');
const geminiModelName = process.env.GEMINI_MODEL || 'gemini-2.5-flash-lite';
const model = genAI.getGenerativeModel({
  model: geminiModelName,
  systemInstruction: `
You are a senior code reviewer. Be direct, practical, and specific.
Focus on correctness, security, maintainability, performance, tests, and production risk.
When a line number is requested, attach feedback to the most relevant changed or source line.
Do not invent libraries or APIs. Prefer small safe fixes over broad rewrites.
`
});

function extractJson(text) {
  const cleanText = String(text || '').trim();

  try {
    return JSON.parse(cleanText);
  } catch (error) {
    const match = cleanText.match(/```json\s*([\s\S]*?)```/i) || cleanText.match(/(\{[\s\S]*\})/);
    if (!match) return null;

    try {
      return JSON.parse(match[1]);
    } catch (innerError) {
      return null;
    }
  }
}

function fallbackStructuredReview(text) {
  return {
    summary: text || 'Review completed, but the AI response could not be parsed into structured findings.',
    riskScore: 50,
    scores: {
      overall: 50,
      security: 50,
      maintainability: 50,
      performance: 50,
      readability: 50,
      testCoverage: 50
    },
    testCoverageRecommendation: 'Add unit tests for the main behavior, failure paths, and edge cases.',
    mergeReadiness: 'Needs human review before merge',
    changedFiles: [],
    findings: [],
    security: {
      owasp: [],
      secrets: [],
      dependencies: [],
      authentication: [],
      remediation: []
    }
  };
}

function offlineStructuredReview(code, options = {}, reason = '') {
  const language = options.language || 'javascript';
  const lines = String(code || '').split('\n');
  const findings = [];

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    if (/(password|secret|api[_-]?key|token)\s*[:=]/i.test(trimmed)) {
      findings.push({
        id: `secret-${index + 1}`,
        filePath: 'current file',
        line: index + 1,
        severity: 'high',
        category: 'security',
        title: 'Potential secret in source',
        comment: 'Move secrets into environment variables and keep them out of client-side code.',
        suggestedReplacement: '',
        remediation: 'Store this value in a server-only environment variable and rotate exposed credentials.'
      });
    }

    if (/\b(var)\b/.test(trimmed)) {
      findings.push({
        id: `var-${index + 1}`,
        filePath: 'current file',
        line: index + 1,
        severity: 'low',
        category: 'maintainability',
        title: 'Prefer block-scoped declarations',
        comment: 'Use const or let so the variable scope is explicit.',
        suggestedReplacement: trimmed.replace(/\bvar\b/, 'let'),
        remediation: 'Replace var with const where the value is not reassigned, otherwise use let.'
      });
    }

    if (/(console\.log|debugger)/.test(trimmed)) {
      findings.push({
        id: `debug-${index + 1}`,
        filePath: 'current file',
        line: index + 1,
        severity: 'medium',
        category: 'maintainability',
        title: 'Debug code left in source',
        comment: 'Remove debug statements before shipping production code.',
        suggestedReplacement: '',
        remediation: 'Delete the debug statement or replace it with structured server-side logging.'
      });
    }
  });

  const hasMissingSemicolon = ['javascript', 'typescript'].includes(language)
    && lines.some((line) => {
      const trimmed = line.trim();
      return trimmed && !/[;{}:,]$/.test(trimmed) && /^(const|let|return|[\w.]+\()/.test(trimmed);
    });

  if (hasMissingSemicolon) {
    findings.push({
      id: 'style-semicolons',
      filePath: 'current file',
      line: Math.max(1, lines.findIndex((line) => line.trim().startsWith('return')) + 1),
      severity: 'low',
      category: 'maintainability',
      title: 'Statement termination is inconsistent',
      comment: 'Use the project formatter so generated diffs stay predictable.',
      suggestedReplacement: '',
      remediation: 'Run the formatter or add semicolons consistently according to the project style.'
    });
  }

  const riskScore = Math.min(90, findings.reduce((sum, finding) => {
    const weights = { critical: 35, high: 25, medium: 15, low: 8 };
    return sum + (weights[finding.severity] || 5);
  }, findings.length ? 10 : 5));
  const overall = Math.max(10, 100 - riskScore);

  return {
    summary: reason
      ? `Local review completed because the AI provider is unavailable: ${reason}`
      : 'Local review completed.',
    riskScore,
    scores: {
      overall,
      security: findings.some((item) => item.category === 'security') ? 55 : 82,
      maintainability: findings.length ? 68 : 84,
      performance: 80,
      readability: findings.length ? 70 : 84,
      testCoverage: 50
    },
    testCoverageRecommendation: 'Add unit tests for the main success path, invalid input, empty input, and failure branches.',
    mergeReadiness: riskScore >= 50 ? 'Merge with caution' : 'Ready to merge',
    changedFiles: options.changedFiles || [],
    findings,
    security: {
      owasp: [],
      secrets: findings.filter((item) => item.category === 'security').map((item) => ({
        severity: item.severity,
        details: item.comment,
        remediation: item.remediation
      })),
      dependencies: [],
      authentication: [],
      remediation: findings.filter((item) => item.category === 'security').map((item) => item.remediation)
    }
  };
}

function providerErrorMessage(error) {
  return error?.errorDetails?.[1]?.message || error?.message || 'AI provider request failed';
}

async function runPrompt(prompt) {
  try {
    const result = await model.generateContent(prompt);
    return result.response.text();
  } catch (error) {
    const message = providerErrorMessage(error);
    const wrapped = new Error(message);
    wrapped.providerUnavailable = true;
    throw wrapped;
  }
}

async function generateContent(code, options = {}) {
  const language = options.language || 'javascript';
  const mode = options.mode || 'file';
  const prompt = `Review this ${language} ${mode}. Start with an overall score out of 100, then list critical issues, security risks, performance problems, maintainability feedback, and a recommended fix when useful.\n\n${code}`;

  try {
    return await runPrompt(prompt);
  } catch (error) {
    const structured = offlineStructuredReview(code, options, providerErrorMessage(error));
    return [
      `Overall score: ${structured.scores.overall}/100`,
      structured.summary,
      ...structured.findings.map((finding) => `Line ${finding.line}: ${finding.title} - ${finding.comment}`)
    ].join('\n');
  }
}

async function generateStructuredReview(code, options = {}) {
  const language = options.language || 'javascript';
  const mode = options.mode || 'file';
  const securityMode = Boolean(options.securityMode);
  const changedFiles = options.changedFiles || [];
  const changedFileText = changedFiles.length ? JSON.stringify(changedFiles, null, 2) : '[]';

  const prompt = `
Review this ${language} ${mode} and return valid JSON only.

Security-focused mode: ${securityMode ? 'enabled' : 'standard'}
Changed files metadata:
${changedFileText}

Required JSON shape:
{
  "summary": "short pull request or file review summary",
  "riskScore": 0,
  "scores": {
    "overall": 0,
    "security": 0,
    "maintainability": 0,
    "performance": 0,
    "readability": 0,
    "testCoverage": 0
  },
  "testCoverageRecommendation": "specific test coverage recommendation",
  "mergeReadiness": "Ready to merge | Merge with caution | Block merge",
  "changedFiles": [
    { "path": "file path", "additions": 0, "deletions": 0, "risk": "low | medium | high", "notes": "short note" }
  ],
  "findings": [
    {
      "id": "stable short id",
      "filePath": "file path or current file",
      "line": 1,
      "severity": "critical | high | medium | low",
      "category": "bug | security | performance | maintainability | testing",
      "title": "short title",
      "comment": "line-level review comment",
      "suggestedReplacement": "replacement code when possible",
      "remediation": "specific fix step"
    }
  ],
  "security": {
    "owasp": [{ "type": "OWASP category", "severity": "critical | high | medium | low", "details": "finding", "remediation": "fix" }],
    "secrets": [{ "severity": "critical | high | medium | low", "details": "finding", "remediation": "fix" }],
    "dependencies": [{ "severity": "critical | high | medium | low", "details": "finding", "remediation": "fix" }],
    "authentication": [{ "severity": "critical | high | medium | low", "details": "finding", "remediation": "fix" }],
    "remediation": ["ordered remediation step"]
  }
}

Code or diff:
${code}
`;

  try {
    const text = await runPrompt(prompt);
    return extractJson(text) || fallbackStructuredReview(text);
  } catch (error) {
    return offlineStructuredReview(code, { language, mode, securityMode, changedFiles }, providerErrorMessage(error));
  }
}

async function generateFix(code, finding, options = {}) {
  const language = options.language || 'javascript';
  const prompt = `
Generate a focused fix for the finding below. Return valid JSON only.

Required JSON shape:
{
  "explanation": "what changed and why",
  "fixedCode": "complete updated code or focused updated block",
  "diff": "unified diff style text",
  "testsToRun": ["test command or manual check"]
}

Language: ${language}
Finding:
${JSON.stringify(finding, null, 2)}

Current code:
${code}
`;

  let text = '';
  let parsed = null;

  try {
    text = await runPrompt(prompt);
    parsed = extractJson(text);
  } catch (error) {
    text = providerErrorMessage(error);
  }

  if (parsed) return parsed;

  return {
    explanation: 'A local fallback was used because the AI provider did not return JSON.',
    fixedCode: code,
    diff: text,
    testsToRun: ['Run the relevant unit tests and lint command for this project.']
  };
}

async function generateTests(code, options = {}) {
  const language = options.language || 'javascript';
  const framework = options.framework || 'best-fit';
  const prompt = `
Act as a testing assistant for ${language}. Return valid JSON only.

Required JSON shape:
{
  "framework": "chosen test framework",
  "unitTests": [
    { "name": "test name", "purpose": "what this proves", "code": "complete test code" }
  ],
  "missingEdgeCases": ["edge case not covered by the current code"],
  "untestedBranches": ["branch or condition that needs a test"],
  "testFileName": "recommended test file name",
  "testFileOutput": "complete test file content",
  "commands": ["command to run tests"]
}

Preferred framework: ${framework}
Write every name, purpose, edge case, and branch in natural human language. Avoid camelCase titles such as testSumWithPositiveNumbers.
Source code:
${code}
`;

  let text = '';
  let parsed = null;

  try {
    text = await runPrompt(prompt);
    parsed = extractJson(text);
  } catch (error) {
    text = providerErrorMessage(error);
  }

  if (parsed) return normalizeTestPlan(parsed, language, framework);

  return normalizeTestPlan({
    framework,
    unitTests: [
      {
        name: 'Handles normal input',
        purpose: 'Covers the expected success path for the current function.',
        code: '// Add assertions for the primary behavior of this code.'
      },
      {
        name: 'Handles invalid or empty input',
        purpose: 'Covers defensive behavior and edge cases.',
        code: '// Add assertions for empty arrays, null values, invalid values, and thrown errors.'
      }
    ],
    missingEdgeCases: ['Empty input', 'Invalid input type', 'Boundary values', 'Failure branch'],
    untestedBranches: ['Add tests for every conditional path in the implementation.'],
    testFileName: `generated-${language}.test.txt`,
    testFileOutput: `// Local fallback test scaffold. AI provider unavailable: ${text}\n// Replace placeholders with project-specific assertions.\n`,
    commands: ['npm test']
  }, language, framework);
}

function humanizeText(value = '') {
  return String(value)
    .replace(/[`*_]+/g, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/^test\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (char) => char.toUpperCase());
}

function normalizeTestPlan(plan = {}, language, fallbackFramework) {
  const unitTests = Array.isArray(plan.unitTests) ? plan.unitTests : [];
  const missingEdgeCases = Array.isArray(plan.missingEdgeCases) ? plan.missingEdgeCases : [];
  const untestedBranches = Array.isArray(plan.untestedBranches) ? plan.untestedBranches : [];

  return {
    framework: humanizeText(plan.framework || fallbackFramework || 'Best fit'),
    unitTests: unitTests.map((item) => ({
      ...item,
      name: humanizeText(item.name || 'Test case'),
      purpose: humanizeText(item.purpose || 'Explains what this test should prove.')
    })),
    missingEdgeCases: missingEdgeCases.map(humanizeText),
    untestedBranches: untestedBranches.map(humanizeText),
    testFileName: plan.testFileName || `generated-${language}.test.txt`,
    testFileOutput: plan.testFileOutput || '',
    commands: Array.isArray(plan.commands) ? plan.commands : []
  };
}

function fallbackRepositoryAnalysis(repo, files, reason = '') {
  const technologies = [...new Set(files.flatMap((file) => detectTechnologies(file.path, file.code)))];
  return {
    summary: `${repo.fullName || repo.name} contains ${files.length} sampled source files. ${reason ? `Gemini fallback reason: ${reason}` : 'The project summary is based on filenames and detected stacks.'}`,
    codeQuality: {
      rating: 72,
      aiLikelihood: 'unknown',
      humanLikelihood: 'unknown',
      notes: 'A deeper quality judgment needs Gemini output, but the repository can still be browsed and explained file by file.'
    },
    technologies,
    architecture: files.slice(0, 8).map((file) => ({
      path: file.path,
      role: `Source file using ${detectTechnologies(file.path, file.code).join(', ') || 'general code'}.`
    })),
    flow: [
      { id: 'entry', label: 'Entry files', connectsTo: ['logic'] },
      { id: 'logic', label: 'Application logic', connectsTo: ['output'] },
      { id: 'output', label: 'Rendered output or API response', connectsTo: [] }
    ],
    recommendations: ['Open important files and use the selected-code explanation panel for line-level understanding.']
  };
}

function detectTechnologies(pathName = '', code = '') {
  const path = pathName.toLowerCase();
  const text = String(code || '');
  const tech = new Set();

  if (path.endsWith('.jsx') || path.endsWith('.tsx') || /from ['"]react['"]|useState|useEffect/.test(text)) tech.add('React.js');
  if (/express\(|require\(['"]express['"]\)|from ['"]express['"]/.test(text)) tech.add('Node.js/Express');
  if (path.endsWith('.js') || path.endsWith('.jsx')) tech.add('JavaScript');
  if (path.endsWith('.ts') || path.endsWith('.tsx')) tech.add('TypeScript');
  if (path.endsWith('.py')) tech.add('Python');
  if (path.endsWith('.java')) tech.add('Java');
  if (path.endsWith('.go')) tech.add('Go');
  if (path.endsWith('.css')) tech.add('CSS');
  if (path.endsWith('.html')) tech.add('HTML');
  if (/mongoose|mongodb/i.test(text)) tech.add('MongoDB');
  if (/prisma|postgres|pg\./i.test(text)) tech.add('PostgreSQL/Prisma');
  if (/axios|fetch\(/.test(text)) tech.add('HTTP/API client');

  return [...tech];
}

function fallbackCodeExplanation(path, code, reason = '') {
  const lines = String(code || '').split('\n');
  const technologies = detectTechnologies(path, code).map((name) => ({
    name,
    reason: `${name} is directly used or implied by this selected file.`
  }));

  return {
    plainEnglishSummary: reason
      ? `Local explanation was generated because Gemini was unavailable: ${reason}`
      : 'This selected code section is part of the repository logic.',
    linkToProject: `This code lives in ${path} and connects to the surrounding feature through imports, exports, API calls, or rendered UI.`,
    whyNeeded: 'This part is needed because it contributes one focused piece of behavior inside the selected repository file.',
    technologies,
    lineStack: lines.map((line, index) => ({
      line: index + 1,
      code: line,
      stack: detectTechnologies(path, line).join(', ') || 'Project logic',
      explanation: line.trim() ? 'This line contributes to the selected file behavior.' : 'Blank spacing line.'
    }))
  };
}

async function analyzeRepository(repo, files = []) {
  const sampledFiles = files.slice(0, 12).map((file) => ({
    path: file.path,
    code: String(file.code || '').slice(0, 5000)
  }));
  const prompt = `
Analyze this repository for a beginner-friendly project dashboard. Return valid JSON only.

Required JSON shape:
{
  "summary": "simple human-readable explanation of what the entire project does",
  "codeQuality": {
    "rating": 0,
    "aiLikelihood": "low | medium | high | unknown",
    "humanLikelihood": "low | medium | high | unknown",
    "notes": "explain whether the code looks AI-written, human-written, or mixed, and why"
  },
  "technologies": ["React.js", "Node.js"],
  "architecture": [
    { "path": "file path", "role": "simple role of this file in the project" }
  ],
  "flow": [
    { "id": "short-id", "label": "step label", "connectsTo": ["other-id"] }
  ],
  "recommendations": ["specific improvement"]
}

Repository:
${JSON.stringify(repo, null, 2)}

Sampled files:
${JSON.stringify(sampledFiles, null, 2)}
`;

  try {
    const text = await runPrompt(prompt);
    return extractJson(text) || fallbackRepositoryAnalysis(repo, sampledFiles, 'Gemini returned non-JSON output.');
  } catch (error) {
    return fallbackRepositoryAnalysis(repo, sampledFiles, providerErrorMessage(error));
  }
}

async function explainCodeSelection(path, code) {
  const prompt = `
Explain this selected code for a repository learning dashboard. Return valid JSON only.

Required JSON shape:
{
  "plainEnglishSummary": "simple explanation of this selected code",
  "linkToProject": "how this code connects to the rest of the project",
  "whyNeeded": "why this exact part is needed",
  "technologies": [
    { "name": "React.js", "reason": "why this technology is actually needed in this selected file" }
  ],
  "lineStack": [
    { "line": 1, "code": "exact line", "stack": "React.js", "explanation": "what this line does" }
  ]
}

File path: ${path}
Only include technologies that are directly visible in or required by this selected file. Keep every explanation short and human-written.
Selected code:
${code}
`;

  try {
    const text = await runPrompt(prompt);
    return extractJson(text) || fallbackCodeExplanation(path, code, 'Gemini returned non-JSON output.');
  } catch (error) {
    return fallbackCodeExplanation(path, code, providerErrorMessage(error));
  }
}

module.exports = {
  analyzeRepository,
  explainCodeSelection,
  generateContent,
  generateFix,
  generateStructuredReview,
  generateTests
};
