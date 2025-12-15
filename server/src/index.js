const path = require('path');
const express = require('express');
const cors = require('cors');
const { generateExchange } = require('./agentLogic');
const { generateLLMExchange } = require('./llmExchange');

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

const staticDir = path.join(__dirname, '..', 'public');
app.use('/public', express.static(staticDir));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', message: 'Dual-agent API online' });
});

app.post('/api/exchange', async (req, res) => {
  const { prompt, previousCode } = req.body || {};
  const apiKey = req.header('x-api-key') || '';

  if (!prompt || typeof prompt !== 'string') {
    return res.status(400).json({ error: 'prompt is required' });
  }

  if (!apiKey) {
    return res.status(401).json({ error: 'x-api-key required' });
  }

  try {
    const exchange = await generateLLMExchange({ prompt, previousCode: previousCode || '', apiKey });
    res.json(exchange);
  } catch (err) {
    console.error('LLM exchange failed', err);
    // fallback to deterministic mock so UI still responds
    try {
      const fallback = generateExchange(prompt, previousCode || '');
      return res.status(502).json({
        error: 'LLM generation failed',
        detail: err.message,
        fallback
      });
    } catch {
      return res.status(502).json({ error: 'LLM generation failed', detail: err.message });
    }
  }
});

app.post('/api/exchange/stream', async (req, res) => {
  const { prompt, previousCode, maxRounds = 4, targetScore = 95 } = req.body || {};
  const apiKey = req.header('x-api-key') || '';

  if (!prompt || typeof prompt !== 'string') {
    return res.status(400).json({ error: 'prompt is required' });
  }
  if (!apiKey) {
    return res.status(401).json({ error: 'x-api-key required' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const sendEvent = (type, payload) => {
    res.write(`event: ${type}\n`);
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    let lastCode = previousCode || '';
    let lastExchange = null;

    for (let i = 0; i < Math.max(1, Math.min(maxRounds, 6)); i++) {
      const exchange = await generateLLMExchange({ prompt, previousCode: lastCode, apiKey });
      lastExchange = exchange;
      sendEvent('iteration', exchange);
      lastCode = exchange.proposal?.code || lastCode;

      const score = exchange.critique?.score || 0;
      if (score >= targetScore) {
        break;
      }
    }

    sendEvent('done', lastExchange || {});
  } catch (err) {
    console.error('Streaming LLM failed', err);
    sendEvent('error', { message: err.message || 'LLM failure' });
  } finally {
    res.end();
  }
});

const port = process.env.PORT || 8080;
app.listen(port, () => {
  console.log(`dual-agent API listening on ${port}`);
});
