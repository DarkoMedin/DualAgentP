const OpenAI = require('openai');
const { randomUUID } = require('crypto');

const parseJSON = (text) => {
  if (!text) return null;
  const fenceMatch = text.match(/```json\s*([\s\S]*?)```/i);
  const body = fenceMatch ? fenceMatch[1] : text;
  try {
    return JSON.parse(body);
  } catch (err) {
    return null;
  }
};

const promptTemplate = (prompt, previousCode = '') => `You orchestrate a two-agent code loop: "proposer" writes code, "critic" reviews and tests.
Return JSON ONLY with fields:
- proposal { title, summary, code } (code in JavaScript, concise, <120 lines)
- critique { summary, score (0-100), actionable [strings] }
- tests [ { name, status in ["pass","warn","fail"], output } ]
- dialogue [ { role: "proposer" | "critic", message: string } ] describing their back-and-forth about THIS prompt.
Ground everything in the user prompt. Avoid generic dataset examples. No markdown, no extra keys.

Prompt: ${prompt}
Previous code (may be empty): ${previousCode}`;

const generateLLMExchange = async ({ prompt, previousCode, apiKey }) => {
  const client = new OpenAI({ apiKey });

  const completion = await client.chat.completions.create({
    model: 'gpt-4o-mini',
    temperature: 0.5,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content:
          'You are a concise proposer/critic pair. Return compact JSON only. Keep code <120 lines, no markdown.'
      },
      {
        role: 'user',
        content: promptTemplate(prompt, previousCode)
      }
    ]
  });

  const content = completion.choices?.[0]?.message?.content || '';
  const parsed = parseJSON(content);
  if (!parsed) {
    throw new Error('LLM response could not be parsed');
  }

  const now = new Date().toISOString();
  return {
    id: randomUUID(),
    prompt,
    proposal: parsed.proposal,
    critique: parsed.critique,
    tests: parsed.tests || [],
    dialogue: parsed.dialogue || [],
    timestamp: now
  };
};

module.exports = { generateLLMExchange };
