const { randomUUID } = require('crypto');

const neonAdjectives = ['Neon', 'Ghost', 'Chrome', 'Voltage', 'Signal', 'Quantum'];
const architectures = [
  'event-driven pipeline',
  'stream-first orchestrator',
  'test-in-the-loop runner',
  'observability-forward API',
  'sandboxed execution pod',
  'low-latency edge worker'
];
const patterns = [
  'circuit-breaker guardrails',
  'prompt-to-plan-to-code chain',
  'critic-before-commit loop',
  'shadow-eval harness',
  'progressive disclosure logging',
  'deterministic replay seeds'
];

const pick = (list, seed, salt = 0) => {
  const index = Math.abs((seed + salt) % list.length);
  return list[index];
};

const createSeed = (input = '') => {
  let hash = 0;
  for (const ch of input) {
    hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  }
  return hash || 7;
};

const synthesizeTitle = (prompt, previousCode) => {
  const seed = createSeed(`${prompt}|${previousCode || ''}`);
  const adj = pick(neonAdjectives, seed);
  const pattern = pick(patterns, seed, 11);
  return `${adj} ${pattern}`;
};

const buildProposal = (prompt, previousCode) => {
  const seed = createSeed(prompt + previousCode);
  const title = synthesizeTitle(prompt, previousCode);
  const architecture = pick(architectures, seed, 3);
  const pattern = pick(patterns, seed, 9);
  const summary = `Route the request through a ${architecture} with ${pattern} so the critic can gate merges.`;

  const code = `// ${title}\n` +
    `// prompt: ${prompt}\n` +
    `const agents = {\n` +
    `  proposer: {\n` +
    `    name: '${title} Proposer',\n` +
    `    propose: (brief) => ({\n` +
    `      plan: 'Draft plan with guards + telemetry + tests',\n` +
    `      code: \`\${brief} -> synthesized module\`\n` +
    `    })\n` +
    `  },\n` +
    `  critic: {\n` +
    `    name: '${title} Critic',\n` +
    `    review: (artifact) => ({\n` +
    `      findings: ['assert invariants', 'stress test IO paths', 'lint generated code'],\n` +
    `      verdict: artifact.includes('TODO') ? 'reject' : 'accept-with-notes'\n` +
    `    })\n` +
    `  }\n` +
    `};\n\n` +
    `function orchestrateCycle(input) {\n` +
    `  const draft = agents.proposer.propose(input);\n` +
    `  const critique = agents.critic.review(draft.code);\n` +
    `  return { draft, critique };\n` +
    `}\n\n` +
    `module.exports = { orchestrateCycle };`;

  return { title, summary, code };
};

const runMockTests = (code, prompt) => {
  const seed = createSeed(code + prompt);
  const tests = [
    {
      name: 'structure',
      status: code.includes('orchestrateCycle') ? 'pass' : 'fail',
      output: 'Ensures orchestrator entrypoint exists'
    },
    {
      name: 'determinism',
      status: seed % 5 === 0 ? 'warn' : 'pass',
      output: seed % 5 === 0 ? 'Seed suggests randomness; add seeding.' : 'Pseudo-random output remains stable.'
    },
    {
      name: 'coverage smoke',
      status: prompt.length % 2 === 0 ? 'pass' : 'warn',
      output: prompt.length % 2 === 0 ? 'Even-length brief hits happy-path.' : 'Odd-length brief skips an edge branch.'
    },
    {
      name: 'lint',
      status: code.includes('TODO') ? 'fail' : 'pass',
      output: code.includes('TODO') ? 'TODO markers detected; block deploy.' : 'No lint blockers found.'
    }
  ];

  return tests;
};

const craftCritique = (code, tests, prompt) => {
  const failed = tests.filter((t) => t.status === 'fail');
  const warns = tests.filter((t) => t.status === 'warn');
  const score = Math.max(0, 100 - failed.length * 25 - warns.length * 10);

  const actionable = [
    'Add fast unit tests around orchestrateCycle inputs and outputs.',
    'Thread a request id through proposer and critic logs.',
    'Expand critic heuristics to catch IO and perf regressions.'
  ];

  const summary = failed.length
    ? 'Critic rejects the draft until blocking tests are addressed.'
    : warns.length
      ? 'Critic accepts with reservations; tighten guardrails.'
      : 'Critic approves; ready to ship.';

  return {
    summary,
    score,
    actionable,
    highlights: [
      `Prompt resonance: ${prompt.slice(0, 80)}`,
      `Code lines: ~${code.split('\n').length}`,
      `Failing: ${failed.length}, Warnings: ${warns.length}`
    ]
  };
};

const generateExchange = (prompt, previousCode = '') => {
  const proposal = buildProposal(prompt, previousCode);
  const tests = runMockTests(proposal.code, prompt);
  const critique = craftCritique(proposal.code, tests, prompt);

  return {
    id: randomUUID(),
    prompt,
    proposal,
    critique,
    tests,
    timestamp: new Date().toISOString()
  };
};

module.exports = {
  generateExchange,
  createSeed
};
