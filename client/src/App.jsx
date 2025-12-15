import { useEffect, useMemo, useRef, useState } from 'react';
import './App.css';

const API_URL = (() => {
  const env = import.meta.env.VITE_API_URL;
  if (env) return env;
  const { protocol, hostname } = window.location;
  return `${protocol}//${hostname}:8080`;
})();

const AgentCard = ({ role, title, content, score }) => (
  <div className={`agent-card ${role}`}>
    <div className="agent-card__head">
      <span className="pill">{title}</span>
      <span className="score">{typeof score === 'number' ? `score ${score}` : ''}</span>
    </div>
    <p className="agent-card__body">{content}</p>
  </div>
);

const Terminal = ({ tests }) => {
  const lines = useMemo(() => {
    if (!tests || tests.length === 0) {
      return ['booting neon harness...', 'awaiting first cycle'];
    }
    return tests.map((test) => {
      const status = test.status.toUpperCase().padEnd(5, ' ');
      return `[${status}] ${test.name} :: ${test.output}`;
    });
  }, [tests]);

  return (
    <div className="terminal">
      <div className="terminal__head">
        <span>Ghost Terminal</span>
        <span className="muted">synthetic tests</span>
      </div>
      <pre className="terminal__body">{lines.join('\n')}</pre>
    </div>
  );
};

const History = ({ history }) => (
  <div className="history">
    <div className="history__head">Recent cycles</div>
    {history.length === 0 && <div className="muted">No runs yet. Fire the thrusters.</div>}
    {history.map((item) => (
      <div key={item.id} className="history__row">
        <div>
          <div className="history__title">{item.proposal.title}</div>
          <div className="muted">{new Date(item.timestamp).toLocaleTimeString()}</div>
        </div>
        <div className="history__tests">
          {item.tests.map((test) => (
            <span key={test.name} className={`pill pill--${test.status}`}>
              {test.name}
            </span>
          ))}
        </div>
      </div>
    ))}
  </div>
);

const ChatLog = ({ timeline, tests, code }) => {
  if (!timeline || timeline.length === 0) {
    return <div className="muted">Run a cycle to see proposer and critic talk.</div>;
  }

  return (
    <div className="chat">
      {timeline.map((node) => (
        <div key={node.id} className={`chat__msg ${node.role}`}>
          <div className="chat__meta">
            <span className="pill">
              {node.role === 'proposer'
                ? 'Neon Proposer'
                : node.role === 'critic'
                  ? 'Ghost Critic'
                  : node.role === 'user'
                    ? 'Prompt'
                    : node.role === 'tests'
                      ? 'Tests'
                      : 'System'}
            </span>
            <span className="muted">{node.ts ? new Date(node.ts).toLocaleTimeString() : ''}</span>
          </div>
          <div className="chat__body">
            {node.role === 'tests' && node.tests ? (
              <div className="chat__tests">
                {node.tests.map((t) => (
                  <span key={t.name} className={`pill pill--${t.status}`}>
                    {t.name}
                  </span>
                ))}
              </div>
            ) : (
              <p>{node.message}</p>
            )}
            {node.role === 'proposer' && code && (
              <pre className="chat__code">
                {code.slice(0, 800)}
                {code.length > 800 ? '\n// ...truncated' : ''}
              </pre>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};

function App() {
  const SAMPLE_PROMPT =
    'Build logistic regression in Python for the Iris dataset with train/test split and accuracy.';
  const [prompt, setPrompt] = useState(SAMPLE_PROMPT);
  const [history, setHistory] = useState([]);
  const [apiKey, setApiKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [liveExchange, setLiveExchange] = useState(null);
  const [chatTimeline, setChatTimeline] = useState([]);
  const [chatHistory, setChatHistory] = useState([]);
  const timelineRef = useRef([]);
  const chatScrollRef = useRef(null);

  const setTimeline = (updater) => {
    setChatTimeline((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      timelineRef.current = next;
      return next;
    });
  };

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTo({ top: chatScrollRef.current.scrollHeight, behavior: 'smooth' });
    }
  }, [chatTimeline]);

  const active = liveExchange || history[history.length - 1];

  const runIteration = async (overridePrompt) => {
    const effectivePrompt = overridePrompt ?? prompt;
    if (!effectivePrompt.trim()) {
      setError('Prompt is required.');
      return;
    }
    if (!apiKey.trim()) {
      setError('API key is required.');
      return;
    }
    setLoading(true);
    setError('');
    setLiveExchange(null);
    const runId = crypto.randomUUID();
    const startTs = new Date().toISOString();
    setTimeline([
      { id: `${runId}-prompt`, role: 'user', message: effectivePrompt, ts: startTs },
      { id: `${runId}-thinking`, role: 'system', message: 'Proposer is thinking...', ts: startTs }
    ]);

    try {
      const response = await fetch(`${API_URL}/api/exchange/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey ? { 'x-api-key': apiKey } : {})
        },
        body: JSON.stringify({
          prompt: effectivePrompt,
          previousCode: active?.proposal?.code || '',
          maxRounds: 5,
          targetScore: 95
        })
      });

      if (!response.ok || !response.body) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || `API error ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const processBuffer = () => {
        const parts = buffer.split('\n\n');
        buffer = parts.pop();
        parts.forEach((chunk) => {
          const lines = chunk.split('\n');
          let event = 'message';
          let data = '';
          lines.forEach((line) => {
            if (line.startsWith('event:')) {
              event = line.replace('event:', '').trim();
            } else if (line.startsWith('data:')) {
              data += line.replace('data:', '').trim();
            }
          });
          if (data) {
            try {
              const parsed = JSON.parse(data);
              if (event === 'iteration') {
                const ts = parsed.timestamp || new Date().toISOString();
                setLiveExchange(parsed);
                setTimeline((prev) => {
                  const withoutThinking = prev.filter((m) => m.role !== 'system');
                  const dialogue = parsed.dialogue && parsed.dialogue.length ? parsed.dialogue : [];
                  const additions = dialogue.length
                    ? dialogue.map((d, idx) => ({
                        id: `${runId}-dlg-${idx}-${ts}`,
                        role: d.role === 'critic' ? 'critic' : 'proposer',
                        message: d.message,
                        ts
                      }))
                    : [
                        {
                          id: `${runId}-prop-${ts}`,
                          role: 'proposer',
                          message: parsed.proposal?.summary || 'Proposer update',
                          ts
                        },
                        {
                          id: `${runId}-crit-${ts}`,
                          role: 'critic',
                          message: parsed.critique?.summary || 'Critic update',
                          ts
                        }
                      ];

                  const testNode =
                    parsed.tests && parsed.tests.length
                      ? [
                          {
                            id: `${runId}-tests-${ts}`,
                            role: 'tests',
                            tests: parsed.tests,
                            ts
                          }
                        ]
                      : [];

                  return [...withoutThinking, ...additions, ...testNode, { id: `${runId}-thinking-${ts}`, role: 'system', message: 'Next round thinking...', ts }];
                });
              } else if (event === 'done') {
                setHistory((prev) => [...prev.slice(-4), parsed]);
                const snapshot = timelineRef.current.concat([
                  {
                    id: `${runId}-final`,
                    role: 'done',
                    message: 'Run completed',
                    ts: parsed.timestamp || new Date().toISOString()
                  }
                ]);
                setChatHistory((prev) => [{ id: runId, timeline: snapshot }, ...prev].slice(0, 5));
                setLiveExchange(null);
                setTimeline((prev) => prev.filter((m) => m.role !== 'system'));
                setLoading(false);
              } else if (event === 'error') {
                setError(parsed.message || 'Stream error');
                setLiveExchange(null);
                setTimeline((prev) => prev.filter((m) => m.role !== 'system'));
                setLoading(false);
              }
            } catch (err) {
              console.error('parse stream error', err);
            }
          }
        });
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        processBuffer();
      }
      buffer += decoder.decode();
      processBuffer();
    } catch (err) {
      setError(err.message);
      setLiveExchange(null);
      setLoading(false);
    }
  };

  const clear = () => {
    setHistory([]);
    setError('');
  };

  const saveChatHistory = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      latestTimeline: timelineRef.current,
      historyRuns: chatHistory
    };
    if (!payload.historyRuns.length && !payload.latestTimeline.length) {
      setError('No chat history to save.');
      return;
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `chat-history-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="viewport">
      <div className="grid-backdrop" />
      <header className="hero">
        <div>
          <p className="eyebrow">cybernetic code lane</p>
          <h1>Dual-Agent Forge</h1>
          <p className="lede">
            Neon proposer drafts code. Ghost critic tears it apart, runs live LLM critiques and quick tests,
            then feeds the loop. Keep iterating until the terminal glows green.
          </p>
          <div className="hero__badges">
            <span className="pill">streaming SSE</span>
            <span className="pill">auto rounds until score &gt;= 95</span>
            <span className="pill pill--glow">{loading ? 'live' : 'ready'}</span>
          </div>
        </div>
        <div className="hero__stats">
          <div className="stat">
            <span className="stat__label">cycles</span>
            <span className="stat__value">{history.length}</span>
          </div>
          <div className="stat">
            <span className="stat__label">last status</span>
            <span className="stat__value">{active ? active.critique.summary : 'idle'}</span>
          </div>
        </div>
      </header>

      <section className="panel">
        <div className="panel__header">
          <span>Mission brief</span>
          <div className="actions">
            <button className="ghost" onClick={() => runIteration()} type="button" disabled={loading || !apiKey}>
              Talk to Agents
            </button>
            <div className="api-key">
              <label htmlFor="apiKey">API key</label>
              <input
                id="apiKey"
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
              />
            </div>
            <button className="ghost" onClick={clear} type="button">
              Reset
            </button>
          </div>
        </div>
        <textarea
          className="prompt"
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Describe what the proposer should build; the critic will test and respond."
        />
        {error && <div className="error">{error}</div>}
      </section>

      <section className="panel split">
        <div className="agents">
          <AgentCard
            role="proposer"
            title="Neon Proposer"
          content={active ? active.proposal.summary : 'Waiting for a prompt. Hit Run cycle to generate a draft.'}
          score={active ? 100 : undefined}
        />
        <AgentCard
          role="critic"
          title="Ghost Critic"
          content={active ? active.critique.summary : 'Critique will appear after the first cycle.'}
          score={active?.critique.score}
        />
          <div className="agent-card mini">
            <div className="agent-card__head">
              <span className="pill">Actions</span>
            </div>
            <ul className="actions-list">
              {(active?.critique.actionable || ['Add fast tests', 'Wire telemetry', 'Tune guardrails']).map(
                (item) => (
                  <li key={item}>{item}</li>
                )
              )}
            </ul>
          </div>
        </div>
        <div className="code-stack">
          <div className="code-card">
            <div className="code-card__head">
              <span>Proposed code</span>
              <span className="muted">{active ? active.proposal.title : 'idle'}</span>
            </div>
            <pre className="code-block">
              {active ? active.proposal.code : '// run a cycle to see the proposer draft code'}
            </pre>
          </div>
          <Terminal tests={active?.tests || []} />
        </div>
      </section>

      <section className="panel">
        <div className="panel__header">
          <span>Agent dialogue</span>
          <span className="muted">
            Proposer &lt;-&gt; Critic {loading && liveExchange ? '(streaming...)' : ''}
          </span>
        </div>
        <div className="chat-scroller" ref={chatScrollRef}>
          <ChatLog
            timeline={
              chatTimeline.length
                ? chatTimeline
                : active
                  ? active.dialogue?.map((d, idx) => ({
                      id: `static-${idx}`,
                      role: d.role,
                      message: d.message,
                      ts: active.timestamp
                    })) || []
                  : []
            }
            tests={active?.tests}
            code={active?.proposal?.code}
          />
        </div>
      </section>

      <History history={history} />

      <section className="panel">
        <div className="panel__header">
          <span>Chat history</span>
          <div className="actions">
            <span className="muted">Last runs</span>
            <button className="ghost" type="button" onClick={saveChatHistory}>
              Save history
            </button>
          </div>
        </div>
        {chatHistory.length === 0 && <div className="muted">No prior chats yet.</div>}
        {chatHistory.map((item) => (
          <div key={item.id} className="chat-history">
            {item.timeline.map((msg) => (
              <div key={msg.id} className={`chat__msg ${msg.role}`}>
                <div className="chat__meta">
                  <span className="pill">{msg.role === 'proposer' ? 'Neon Proposer' : msg.role === 'critic' ? 'Ghost Critic' : msg.role === 'user' ? 'Prompt' : 'System'}</span>
                  <span className="muted">{msg.ts ? new Date(msg.ts).toLocaleTimeString() : ''}</span>
                </div>
                <div className="chat__body">
                  {msg.tests ? (
                    <div className="chat__tests">
                      {msg.tests.map((t) => (
                        <span key={t.name} className={`pill pill--${t.status}`}>
                          {t.name}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p>{msg.message}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}

export default App;
